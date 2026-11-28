import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { buildPackage, openPackage } from '../../src/aesx-draft.js';
import { loadPolicy } from '../policy.mjs';
import { createPilotServer } from '../server.mjs';
import { openStore, RequestError } from '../store.mjs';

const alice = '@alice:hexfield.local';
const bob = '@bob:hexfield.local';
const secret = '00112233445566778899AABBCCDDEEFF';
const marker = 'synthetic private content';
const encode = value => new TextEncoder().encode(value);
const fixture = () => buildPackage([{ name: 'private.txt', type: 'file', bytes: encode(marker) }], { mode: 'key', secret });

test('Vault checks ownership, serializes revisions, and purges displaced versions', () => {
  let now = 10_000;
  const policy = { ...loadPolicy({}), versionRetention: 20, quotaBytes: 10 };
  const store = openStore(':memory:', policy, () => now);
  try {
    const initial = store.write(alice, { kind: 'package', payload: encode('first') });
    assert.throws(() => store.read(bob, initial.id), { status: 404 });
    assert.throws(() => store.remove(bob, initial.id, 1), { status: 404 });
    assert.throws(() => store.write(bob, { id: initial.id, expected: 1, kind: 'package', payload: encode('bogus') }), { status: 404 });
    const current = store.write(alice, { id: initial.id, expected: 1, kind: 'package', payload: encode('later') });
    assert.equal(current.revision, 2);
    assert.throws(() => store.write(alice, { id: initial.id, expected: 1, kind: 'package', payload: encode('stale') }), { status: 409 });
    assert.throws(() => store.write(alice, { id: initial.id, expected: 2, kind: 'package', payload: encode('quota') }), { status: 413 });
    assert.deepEqual(store.versions(alice, initial.id).map(item => item.revision), [2, 1]);
    assert.equal(new TextDecoder().decode(store.read(alice, initial.id, 1)), 'first');
    now += 20;
    store.sweep();
    assert.throws(() => store.read(alice, initial.id, 1), { status: 404 });
    assert.equal(new TextDecoder().decode(store.read(alice, initial.id)), 'later');
    assert.equal(store.usage(alice), 5);
  } finally {
    store.close();
  }
});

test('hosted links expire, revoke, enforce limits and retain bounded access history', () => {
  let now = 10_000;
  const store = openStore(':memory:', { ...loadPolicy({}), accessRetention: 10 }, () => now);
  try {
    const single = store.createLink(alice, encode('single'), 1, 1);
    assert.equal(new TextDecoder().decode(store.redeem(single.token)), 'single');
    assert.throws(() => store.redeem(single.token), { status: 404 });
    assert.throws(() => store.history(bob, single.id), { status: 404 });
    assert.equal(store.history(alice, single.id).length, 1);
    const retry = store.createLink(alice, encode('retry'), 1, null);
    assert.throws(() => store.revoke(bob, retry.id), { status: 404 });
    store.revoke(alice, retry.id);
    assert.throws(() => store.redeem(retry.token), { status: 404 });
    const expires = store.createLink(alice, encode('expires'), 1, null);
    now = expires.expires;
    assert.throws(() => store.redeem(expires.token), { status: 404 });
    assert.equal(store.history(alice, single.id).length, 0);
    store.sweep();
    assert.equal(store.usage(alice), 0);
  } finally {
    store.close();
  }
});

test('Matrix media and Vault share an account budget without mixing ownership', () => {
  const store = openStore(':memory:', { ...loadPolicy({}), quotaBytes: 10 });
  try {
    const allocation = store.reserveMedia(alice, 7);
    assert.throws(() => store.createLink(alice, encode('four'), 1, null), { status: 413 });
    assert.doesNotThrow(() => store.write(bob, { kind: 'package', payload: encode('other') }));
    store.clear(alice);
    assert.equal(store.usage(alice), 7);
    store.releaseRejectedMedia(allocation);
    assert.equal(store.usage(alice), 0);
    assert.equal(store.usage(bob), 5);
  } finally {
    store.close();
  }
});

test('HTTP Vault and sharing enforce account identity and transfer valid ciphertext only', async () => {
  const policy = loadPolicy({});
  const store = openStore(':memory:', policy);
  const server = createPilotServer({ store, policy, authenticate(authorization) {
    if (authorization === 'Bearer alice') return alice;
    if (authorization === 'Bearer bob') return bob;
    throw new RequestError(401, 'Invalid session.');
  } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = 'http://127.0.0.1:' + server.address().port;
  async function call(path, { token, method = 'GET', payload, revision, origin } = {}) {
    const headers = new Headers();
    if (token) headers.set('Authorization', 'Bearer ' + token);
    if (payload !== undefined) headers.set('Content-Type', 'application/octet-stream');
    if (revision !== undefined) headers.set('If-Match', revision);
    if (origin) headers.set('Origin', origin);
    return fetch(address + path, { headers, method, body: payload });
  }
  try {
    const payload = await fixture();
    assert.equal((await call('/api/vault')).status, 401);
    assert.equal((await call('/api/vault', { token: 'revoked' })).status, 401);
    assert.equal((await call('/api/vault', { token: 'alice', origin: 'https://external.invalid' })).status, 403);
    assert.equal((await call('/api/vault?kind=package', { token: 'alice', method: 'POST', payload: marker })).status, 400);
    const saved = await call('/api/vault?kind=package', { token: 'alice', method: 'POST', payload });
    assert.equal(saved.status, 201);
    const record = await saved.json();
    const path = '/api/vault/' + record.id;
    assert.equal((await call(path, { token: 'bob' })).status, 404);
    assert.equal((await call(path, { token: 'bob', method: 'DELETE', revision: 1 })).status, 404);
    assert.deepEqual((await (await call('/api/vault', { token: 'bob' })).json()).records, []);
    const original = await call(path, { token: 'alice' });
    assert.equal(original.headers.get('cache-control'), 'no-store');
    assert.equal(original.headers.get('content-type'), 'application/octet-stream');
    const ciphertext = await original.text();
    assert.equal(ciphertext, payload);
    assert.equal(ciphertext.includes(marker), false);
    assert.equal(ciphertext.includes('private.txt'), false);
    const result = await openPackage(ciphertext, secret);
    assert.equal(new TextDecoder().decode(result[0].bytes), marker);
    const changes = await Promise.all([
      call(path + '?kind=package', { token: 'alice', method: 'PUT', revision: 1, payload }),
      call(path + '?kind=package', { token: 'alice', method: 'PUT', revision: 1, payload }),
    ]);
    assert.deepEqual(changes.map(change => change.status).sort(), [200, 409]);
    const share = await (await call('/api/links?hours=1&requests=1', { token: 'alice', method: 'POST', payload })).json();
    const list = await (await call('/api/links', { token: 'alice' })).text();
    assert.equal(list.includes(share.token), false);
    const redemptions = await Promise.all([
      call('/api/redeem', { method: 'POST', payload: share.token }),
      call('/api/redeem', { method: 'POST', payload: share.token }),
    ]);
    assert.deepEqual(redemptions.map(response => response.status).sort(), [200, 404]);
    assert.equal(await redemptions.find(response => response.ok).text(), payload);
    assert.equal((await call('/api/links/' + share.id + '/history', { token: 'bob' })).status, 404);
    assert.equal((await call('/api/links/' + share.id + '/history', { token: 'alice', method: 'DELETE' })).status, 200);
    assert.equal((await call('/api/data', { token: 'alice', method: 'DELETE' })).status, 204);
    assert.equal((await call(path, { token: 'alice' })).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});
