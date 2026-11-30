import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { buildPackage, openPackage } from '../../src/aesx-draft.js';
import { loadPolicy } from '../policy.mjs';
import { createPilotServer } from '../server.mjs';
import { openStore } from '../store.mjs';

const alice = '@alice:hexfield.local';
const bob = '@bob:hexfield.local';
const secret = '00112233445566778899AABBCCDDEEFF';
const marker = 'synthetic private content';
const encode = value => new TextEncoder().encode(value);
const fixture = () => buildPackage([{ name: 'private.txt', type: 'file', bytes: encode(marker) }], { mode: 'key', secret });

test('Vault checks ownership, serializes revisions, and purges displaced versions', async () => {
  let now = 10_000;
  const policy = { ...loadPolicy({}), versionRetention: 20, quotaBytes: 10 };
  const store = openStore(':memory:', policy, () => now);
  try {
    const initial = await store.write(alice, { kind: 'package', payload: encode('first') });
    await assert.rejects(() => store.read(bob, initial.id), { status: 404 });
    await assert.rejects(() => store.remove(bob, initial.id, 1), { status: 404 });
    await assert.rejects(() => store.write(bob, { id: initial.id, expected: 1, kind: 'package', payload: encode('bogus') }), { status: 404 });
    const current = await store.write(alice, { id: initial.id, expected: 1, kind: 'package', payload: encode('later') });
    assert.equal(current.revision, 2);
    await assert.rejects(() => store.write(alice, { id: initial.id, expected: 1, kind: 'package', payload: encode('stale') }), { status: 409 });
    await assert.rejects(() => store.write(alice, { id: initial.id, expected: 2, kind: 'package', payload: encode('quota') }), { status: 413 });
    assert.deepEqual((await store.versions(alice, initial.id)).map(item => item.revision), [2, 1]);
    assert.equal(new TextDecoder().decode(await store.read(alice, initial.id, 1)), 'first');
    now += 20;
    await store.sweep();
    await assert.rejects(() => store.read(alice, initial.id, 1), { status: 404 });
    assert.equal(new TextDecoder().decode(await store.read(alice, initial.id)), 'later');
    assert.equal(await store.usage(alice), 5);
  } finally {
    await store.close();
  }
});

test('hosted links expire, revoke, enforce limits and retain bounded access history', async () => {
  let now = 10_000;
  const store = openStore(':memory:', { ...loadPolicy({}), accessRetention: 10 }, () => now);
  try {
    const single = await store.createLink(alice, encode('single'), 1, 1);
    assert.equal(new TextDecoder().decode(await store.redeem(single.token)), 'single');
    await assert.rejects(() => store.redeem(single.token), { status: 404 });
    await assert.rejects(() => store.history(bob, single.id), { status: 404 });
    assert.equal((await store.history(alice, single.id)).length, 1);
    const retry = await store.createLink(alice, encode('retry'), 1, null);
    await assert.rejects(() => store.revoke(bob, retry.id), { status: 404 });
    await store.revoke(alice, retry.id);
    await assert.rejects(() => store.redeem(retry.token), { status: 404 });
    const expires = await store.createLink(alice, encode('expires'), 1, null);
    now = expires.expires;
    await assert.rejects(() => store.redeem(expires.token), { status: 404 });
    assert.equal((await store.history(alice, single.id)).length, 0);
    await store.sweep();
    assert.equal(await store.usage(alice), 0);
  } finally {
    await store.close();
  }
});

test('HTTP Vault, shares and stored files enforce account identity and transfer valid ciphertext only', async () => {
  const policy = loadPolicy({});
  const store = openStore(':memory:', policy);
  const server = createPilotServer({ store, policy });
  const sessions = {};
  for (const [githubId, name] of [['1', 'alice'], ['2', 'bob']]) {
    const cookie = await store.startSession(githubId, name);
    sessions[name] = { cookie, id: (await store.session(cookie)).id };
  }
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = 'http://127.0.0.1:' + server.address().port;
  async function call(path, { token, method = 'GET', payload, revision, origin, fileName } = {}) {
    const headers = new Headers();
    if (token) {
      headers.set('Cookie', 'hexfield=' + (sessions[token]?.cookie ?? 'invalid'));
      headers.set('X-HEXFIELD-SESSION', sessions[token]?.id ?? 'invalid');
    }
    if (payload !== undefined) headers.set('Content-Type', 'application/octet-stream');
    if (revision !== undefined) headers.set('If-Match', revision);
    if (origin) headers.set('Origin', origin);
    if (fileName !== undefined) headers.set('X-File-Name', encodeURIComponent(fileName));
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

    const fileName = 'résumé.pdf';
    const filePayload = await buildPackage([{ name: fileName, type: 'file', bytes: encode(marker) }], { mode: 'password', secret });
    const saveFile = (body, name = fileName) => call('/api/files', { token: 'alice', method: 'POST', payload: body, fileName: name });
    assert.equal((await saveFile(marker)).status, 400);
    assert.equal((await saveFile(payload)).status, 400);
    assert.equal((await saveFile(filePayload, '../private.txt')).status, 400);
    const fileResponse = await saveFile(filePayload);
    assert.equal(fileResponse.status, 201);
    const file = await fileResponse.json();
    assert.equal(file.name, fileName);
    const filePath = '/api/files/' + file.id;
    assert.equal((await call('/api/files')).status, 401);
    assert.deepEqual(await (await call('/api/files', { token: 'alice' })).json(), [file]);
    assert.deepEqual(await (await call('/api/files', { token: 'bob' })).json(), []);
    assert.equal((await call(filePath, { token: 'bob' })).status, 404);
    assert.equal((await call(filePath, { token: 'bob', method: 'DELETE' })).status, 404);
    assert.equal((await call('/api/vault/' + file.id, { token: 'alice' })).status, 404);
    assert.equal((await call('/api/files/' + record.id, { token: 'alice' })).status, 404);
    assert.equal(await (await call(filePath, { token: 'alice' })).text(), filePayload);
    const vault = await (await call('/api/vault', { token: 'alice' })).json();
    assert.deepEqual(vault.records.map(record => record.kind), ['package']);

    assert.equal((await call('/api/data', { token: 'alice', method: 'DELETE' })).status, 204);
    assert.equal((await call(path, { token: 'alice' })).status, 404);
    assert.equal((await call(filePath, { token: 'alice' })).status, 404);
    assert.deepEqual(await (await call('/api/files', { token: 'alice' })).json(), []);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await store.close();
  }
});
