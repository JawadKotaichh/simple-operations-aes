import assert from 'node:assert/strict';
import { generateVAPIDKeys } from 'web-push';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { workshopValue } from '../../src/workshop-sync.js';
import { createPushService, validateSubscription } from '../push.mjs';
import { createPilotServer } from '../server.mjs';
import { openStore, RequestError } from '../store.mjs';
import { loadPolicy } from '../policy.mjs';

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

test('Workshop compares record identity and version; retirement clears and blocks new data', () => {
  const store = openStore(':memory:', loadPolicy({}));
  try {
    const record = store.write(owner, { expected: 0, kind: 'workshop-progress', payload: bytes });
    assert.equal(store.workshop(other, 'workshop-progress'), undefined);
    assert.throws(() => store.write(owner, { expected: 1, expectedId: 'wrong-id', kind: 'workshop-progress', payload: bytes }), { status: 409 });
    assert.equal(store.write(owner, { expected: 1, expectedId: record.id, kind: 'workshop-progress', payload: bytes }).revision, 2);
    const share = store.createLink(owner, bytes, 1, null);
    store.savePush(owner, 'DEVICE', 'subscription-id', 'test-subscription');
    store.retire(owner);
    store.retire(owner);
    assert.equal(store.retired(owner), true);
    assert.equal(store.usage(owner), 0);
    assert.equal(store.workshop(owner, 'workshop-progress'), undefined);
    assert.equal(store.pushById('subscription-id'), undefined);
    assert.throws(() => store.redeem(share.token), { status: 404 });
    assert.throws(() => store.write(owner, { expected: 0, kind: 'workshop-progress', payload: bytes }), { status: 403 });
    assert.equal(store.retired(other), false);
  } finally { store.close(); }
});

async function local(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return new URL('http://127.0.0.1:' + server.address().port);
}

const shutdown = server => new Promise(resolve => server.close(resolve));

test('Browser push forwards a generic event once and removes an expired endpoint', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  const pusherRequests = [];
  const notices = [];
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
        if (notices.length === 2) throw Object.assign(new Error('gone'), { statusCode: 410 });
      },
    });
    assert.equal(service.accepts('127.0.0.1'), false);
    const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/fixture', keys: { p256dh: keys.publicKey, auth: 'A'.repeat(22) } };
    assert.throws(() => validateSubscription({ ...subscription, endpoint: 'https://fcm.googleapis.com.example.invalid/push' }), { status: 400 });
    await service.enable(owner, 'DEVICE', 'Bearer synthetic', subscription);
    const registration = pusherRequests[0];
    assert.equal(registration.data.format, 'event_id_only');
    const input = { notification: { devices: [{ app_id: registration.app_id, pushkey: registration.pushkey }],
      event_id: '$first', content: { body: 'must never be forwarded' } } };
    await service.notify(registration.pushkey, input);
    await service.notify(registration.pushkey, input);
    assert.deepEqual(notices, ['activity']);
    input.notification.event_id = '$second';
    assert.deepEqual(await service.notify(registration.pushkey, input), { rejected: [registration.pushkey] });
    assert.equal(service.enabled(owner, 'DEVICE'), false);
  } finally {
    await shutdown(mock);
    store.close();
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
    store.close();
  }
});
