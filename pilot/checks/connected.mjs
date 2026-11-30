import assert from 'node:assert/strict';
import { generateVAPIDKeys } from 'web-push';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { workshopValue } from '../../src/workshop-sync.js';
import { createPushService, loadVapid, validateSubscription } from '../push.mjs';
import { createPilotServer } from '../server.mjs';
import { openStore, RequestError } from '../store.mjs';
import { loadPolicy } from '../policy.mjs';
import { reconcileMedia } from '../media-reconciliation.mjs';

const owner = '@alice:hexfield.local';
const other = '@bob:hexfield.local';
const bytes = Buffer.from('ciphertext fixture');

test('Workshop snapshots exclude unexpected fields and constrain public recipes', () => {
  assert.deepEqual(workshopValue('experiment', [
    { fixture: 'fips-197-aes128-v1', target: 'key', bit: 12, secret: 'discarded' },
    { fixture: 'wrong', target: 'key', bit: 12 },
  ]), [{ fixture: 'fips-197-aes128-v1', target: 'key', bit: 12 }]);
  const progress = workshopValue('progress', {
    completed: [0, 0, 4, 9], practiceAttempts: [5, 10001], challengeBest: 8, answer: 'discarded',
  });
  assert.deepEqual(progress.completed, [0, 4]);
  assert.equal(progress.practiceAttempts[1], 0);
  assert.equal(progress.answer, undefined);
});

test('Workshop compares record identity and version; retirement clears and blocks new data', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  try {
    const record = await store.write(owner, { expected: 0, kind: 'workshop-progress', payload: bytes });
    assert.equal(await store.workshop(other, 'workshop-progress'), undefined);
    await assert.rejects(() => store.write(owner, { expected: 1, expectedId: 'wrong-id', kind: 'workshop-progress', payload: bytes }), { status: 409 });
    assert.equal((await store.write(owner, { expected: 1, expectedId: record.id, kind: 'workshop-progress', payload: bytes })).revision, 2);
    const share = await store.createLink(owner, bytes, 1, null);
    await store.savePush(owner, 'DEVICE', 'subscription-id', 'test-subscription');
    await store.retire(owner);
    await store.retire(owner);
    assert.equal(await store.retired(owner), true);
    assert.equal(await store.usage(owner), 0);
    assert.equal(await store.workshop(owner, 'workshop-progress'), undefined);
    assert.equal(await store.pushById('subscription-id'), undefined);
    await assert.rejects(() => store.redeem(share.token), { status: 404 });
    await assert.rejects(() => store.write(owner, { expected: 0, kind: 'workshop-progress', payload: bytes }), { status: 403 });
    assert.equal(await store.retired(other), false);
  } finally { await store.close(); }
});

async function local(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return new URL('http://127.0.0.1:' + server.address().port);
}

const shutdown = server => new Promise(resolve => server.close(resolve));

test('Matrix downloads enforce the byte limit on chunked upstream responses', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  const upstream = createServer(async (_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    const chunk = Buffer.alloc(1024 * 1024);
    try {
      for (let index = 0; index < 26; index += 1) {
        if (!response.write(chunk)) await once(response, 'drain', { signal: AbortSignal.timeout(3000) });
      }
    } catch { /* The gateway closes the upstream when its byte budget is exhausted. */ }
    finally { response.end(); }
  });
  const address = await local(upstream);
  const gateway = createPilotServer({ store, policy: loadPolicy({}), upstream: address, authenticate: async () => owner });
  const origin = await local(gateway);
  try {
    const response = await fetch(new URL('/_matrix/client/v1/media/download/hexfield.local/fixture', origin), {
      headers: { Authorization: 'Bearer synthetic' },
    });
    assert.equal(response.headers.get('content-type'), 'application/octet-stream');
    await assert.rejects(response.arrayBuffer());
  } finally { await shutdown(gateway); await shutdown(upstream); await store.close(); }
});

test('Registration defaults to invitations, validates inputs and completes the Synapse token stage', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  let bodies = [];
  const upstream = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const input = JSON.parse(Buffer.concat(chunks));
    bodies.push(input);
    if (!input.auth) response.writeHead(401).end(JSON.stringify({ session: 'fixture', flows: [{ stages: ['m.login.registration_token'] }] }));
    else response.writeHead(input.auth.token === 'valid' ? 200 : 403).end(JSON.stringify({ user_id: owner }));
  });
  const upstreamURL = await local(upstream);
  const gateway = createPilotServer({ store, policy: loadPolicy({}), upstream: upstreamURL });
  const origin = await local(gateway);
  const register = (input, path = '/api/register') => fetch(new URL(path, origin), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  const input = { username: 'alice', password: 'synthetic-password', invitation: 'valid' };
  try {
    assert.equal((await register(input, '/_matrix/client/v3/register')).status, 403);
    assert.equal((await register(input, '/_matrix/client/v3/%72egister')).status, 400);
    assert.equal((await register({ ...input, username: 'idp_reserved' })).status, 400);
    assert.equal((await register({ ...input, invitation: '' })).status, 400);
    assert.equal(bodies.length, 0);
    assert.equal((await register({ ...input, invitation: 'invalid' })).status, 403);
    bodies = [];
    const result = await register(input);
    assert.equal(result.status, 201);
    assert.deepEqual(await result.json(), { username: 'alice' });
    assert.equal(bodies[0].inhibit_login, true);
    assert.deepEqual(bodies[1].auth, { type: 'm.login.registration_token', session: 'fixture', token: 'valid' });
    assert.equal(bodies[1].admin, undefined);
  } finally { await shutdown(gateway); await shutdown(upstream); await store.close(); }
});

test('Media inventory reconciles ambiguous uploads, expiry and concurrent reservations', async () => {
  let now = 1000;
  const store = openStore(':memory:', loadPolicy({}), () => now);
  try {
    await store.reserveMedia(owner, 50);
    let calls = 0;
    let concurrent = true;
    let expired = false;
    const request = async () => {
      calls += 1;
      if (concurrent) { concurrent = false; await store.reserveMedia(owner, 60); }
      return Response.json({ media: expired ? [] : [{ media_id: 'uploaded', media_length: 50 }] });
    };
    const sweep = () => reconcileMedia(store, 'http://127.0.0.1:8008', 'Bearer synthetic', assert.fail, request);
    await sweep();
    assert.equal(calls, 0);
    now += 300_001;
    await sweep();
    assert.equal(await store.usage(owner), 110);
    now += 300_001;
    await sweep();
    await sweep();
    assert.equal(await store.usage(owner), 50);
    expired = true;
    await sweep();
    assert.equal(await store.usage(owner), 0);
  } finally { await store.close(); }
});

test('VAPID initialization publishes one complete key pair and preserves corrupt files for recovery', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hexfield-vapid-'));
  const path = join(directory, 'vapid.json');
  try {
    const results = await Promise.all(Array.from({ length: 8 }, () => loadVapid(path)));
    assert.ok(results.every(keys => keys.publicKey === results[0].publicKey && keys.privateKey === results[0].privateKey));
    assert.deepEqual(await readdir(directory), ['vapid.json']);
    for (const invalid of ['truncated fixture', JSON.stringify({ ...results[0], publicKey: generateVAPIDKeys().publicKey })]) {
      await writeFile(path, invalid);
      await assert.rejects(loadVapid(path), { message: 'Stored VAPID keys are invalid. Restore the original key file.' });
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('Browser push deduplicates success and in-flight failures, retries and removes an expired endpoint', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  const pusherRequests = [];
  const notices = [];
  const failure = Promise.withResolvers();
  const entered = Promise.withResolvers();
  const mock = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    pusherRequests.push(JSON.parse(Buffer.concat(chunks)));
    response.writeHead(200).end('{}');
  });
  const upstream = await local(mock);
  try {
    const keys = generateVAPIDKeys();
    const service = createPushService({
      store, upstream, keys, subject: 'mailto:test@hexfield.local', callbackRoot: 'http://gateway/internal/',
      synapseAddress: '172.29.253.11',
      deliver: async (_subscription, message) => {
        notices.push(message);
        if (notices.length === 2) { entered.resolve(); await failure.promise; }
        if (notices.length === 4) throw Object.assign(new Error('gone'), { statusCode: 410 });
      },
    });
    assert.equal(service.accepts('127.0.0.1'), false);
    const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: keys.publicKey, auth: 'A'.repeat(22) } };
    assert.throws(() => validateSubscription({ ...subscription, endpoint: 'https://fcm.googleapis.com.example.invalid/push' }), { status: 400 });
    await Promise.all([
      service.enable(owner, 'DEVICE', 'Bearer synthetic', subscription),
      service.enable(owner, 'DEVICE', 'Bearer synthetic', { ...subscription, endpoint: subscription.endpoint + '-renewed' }),
    ]);
    const registration = pusherRequests[0];
    assert.equal(pusherRequests[1].pushkey, registration.pushkey);
    assert.equal(registration.data.format, 'event_id_only');
    const input = { notification: { devices: [{ app_id: registration.app_id, pushkey: registration.pushkey }],
      event_id: '$first', content: { body: 'must never be forwarded' } } };
    await service.notify(registration.pushkey, input);
    await service.notify(registration.pushkey, input);
    assert.deepEqual(notices, ['activity']);
    input.notification.event_id = '$second';
    const first = service.notify(registration.pushkey, input);
    await entered.promise;
    const duplicate = service.notify(registration.pushkey, input);
    const both = Promise.allSettled([first, duplicate]);
    // Let the duplicate finish looking up the subscription before delivery fails.
    await store.pushById(registration.pushkey);
    failure.reject(new Error('temporary provider failure'));
    assert.deepEqual((await both).map(result => result.reason.status), [502, 502]);
    assert.deepEqual(await service.notify(registration.pushkey, input), { rejected: [] });
    assert.equal(notices.length, 3);
    input.notification.event_id = '$third';
    assert.deepEqual(await service.notify(registration.pushkey, input), { rejected: [registration.pushkey] });
    assert.equal(await service.enabled(owner, 'DEVICE'), false);
  } finally {
    await shutdown(mock);
    await store.close();
  }
});

test('OIDC gateway preserves provider cookies and denies unapproved redirects', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  let providerRedirect = 'https://provider.example.invalid/authorize';
  const issuer = new URL('https://provider.example.invalid');
  const upstream = createServer((_request, response) => response.writeHead(302, {
    Location: providerRedirect, 'Set-Cookie': 'oidc_session=opaque; HttpOnly; Secure; SameSite=None',
  }).end());
  const address = await local(upstream);
  const gateway = createPilotServer({ store, policy: loadPolicy({}), upstream: address, issuer,
    authenticate: async () => { throw new RequestError(401, 'Sign in.'); },
  });
  const origin = await local(gateway);
  const endpoint = new URL('/_matrix/client/v3/login/sso/redirect/oidc-hexfield', origin);
  try {
    endpoint.searchParams.set('redirectUrl', 'https://untrusted.example.invalid/');
    assert.equal((await fetch(endpoint, { redirect: 'manual' })).status, 400);
    endpoint.searchParams.set('redirectUrl', origin.origin + '/?sso=' + 'a'.repeat(32));
    const allowed = await fetch(endpoint, { redirect: 'manual' });
    assert.equal(allowed.status, 302);
    assert.equal(allowed.headers.get('location'), providerRedirect);
    assert.ok(allowed.headers.get('set-cookie').includes('HttpOnly'));
    providerRedirect = 'https://other.example.invalid/';
    assert.equal((await fetch(endpoint, { redirect: 'manual' })).status, 502);
  } finally {
    await shutdown(gateway);
    await shutdown(upstream);
    await store.close();
  }
});
