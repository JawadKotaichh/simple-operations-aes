import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { workshopValue } from '../../src/workshop-sync.js';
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

test('Workshop compares record identity and version; retirement clears and blocks new data', async () => {
  const store = openStore(':memory:', loadPolicy({}));
  try {
    const record = await store.write(owner, { expected: 0, kind: 'workshop-progress', payload: bytes });
    assert.equal(await store.workshop(other, 'workshop-progress'), undefined);
    await assert.rejects(() => store.write(owner, { expected: 1, expectedId: 'wrong-id', kind: 'workshop-progress', payload: bytes }), { status: 409 });
    assert.equal((await store.write(owner, { expected: 1, expectedId: record.id, kind: 'workshop-progress', payload: bytes })).revision, 2);
    const share = await store.createLink(owner, bytes, 1, null);
    await store.retire(owner);
    await store.retire(owner);
    assert.equal(await store.retired(owner), true);
    assert.equal(await store.usage(owner), 0);
    assert.equal(await store.workshop(owner, 'workshop-progress'), undefined);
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

test('The gateway forwards account routes and rejects unrelated Matrix endpoints', async () => {
  const policy = loadPolicy({});
  const store = openStore(':memory:', policy);
  const forwarded = [];
  const upstream = createServer((request, response) => {
    forwarded.push(request.method + ' ' + request.url);
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  });
  const upstreamURL = await local(upstream);
  const gateway = createPilotServer({ store, policy, upstream: upstreamURL });
  const origin = await local(gateway);
  try {
    const request = (path, method = 'GET') => fetch(new URL(path, origin), {
      method, headers: { Authorization: 'Bearer synthetic' },
    });
    assert.equal((await request('/_matrix/client/versions')).status, 200);
    assert.equal((await request('/_matrix/client/v3/login', 'POST')).status, 200);
    assert.equal((await request('/_matrix/client/v3/devices/TEST', 'DELETE')).status, 200);
    const unavailable = [
      ['/_matrix/client/v3/sync', 'GET'],
      ['/_matrix/client/v3/createRoom', 'POST'],
      ['/_matrix/client/v3/room_keys/version', 'GET'],
      ['/_matrix/media/v3/upload', 'POST'],
      ['/_matrix/federation/v1/version', 'GET'],
      ['/api/push', 'GET'],
      ['/push-worker.js', 'GET'],
    ];
    for (const [path, method] of unavailable) assert.equal((await request(path, method)).status, 404, path);
    assert.deepEqual(forwarded, [
      'GET /_matrix/client/versions', 'POST /_matrix/client/v3/login', 'DELETE /_matrix/client/v3/devices/TEST',
    ]);
  } finally { await shutdown(gateway); await shutdown(upstream); await store.close(); }
});
