import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { buildPackage, openPackage } from '../../src/aesx-draft.js';

const mode = process.argv[2];
const path = process.env.HEXFIELD_RESTORE_FIXTURE;
if (!['write', 'read'].includes(mode) || !path || !process.env.PILOT_TEST_ADMIN_PASSWORD) throw new Error('Configure the native restore fixture.');
const secret = '00112233445566778899AABBCCDDEEFF';
const origin = 'http://127.0.0.1:4174';
const login = await fetch(origin + '/_matrix/client/v3/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ type: 'm.login.password', identifier: { type: 'm.id.user', user: process.env.PILOT_TEST_ADMIN },
    password: process.env.PILOT_TEST_ADMIN_PASSWORD }),
});
assert.equal(login.status, 200);
const authorization = 'Bearer ' + (await login.json()).access_token;
async function call(route, body) {
  const response = await fetch(origin + route, {
    method: body === undefined ? 'GET' : 'POST', body,
    headers: { Authorization: authorization, ...(body && { 'Content-Type': 'application/octet-stream' }) },
    signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  assert.ok(response.ok, route.split('?')[0] + ' returned ' + response.status);
  return response;
}
try {
  if (mode === 'write') {
    const payload = await buildPackage([{ name: 'restore.txt', type: 'file', bytes: Buffer.from('synthetic native restore') }], { mode: 'key', secret });
    const record = await (await call('/api/vault?kind=package', payload)).json();
    const media = await (await call('/_matrix/media/v3/upload', payload)).json();
    assert.match(media.content_uri, /^mxc:\/\/hexfield\.local\/[A-Za-z0-9_-]+$/);
    await writeFile(path, JSON.stringify({ id: record.id, mxc: media.content_uri }));
  } else {
    const expected = JSON.parse(await readFile(path, 'utf8'));
    const vault = await (await call('/api/vault/' + expected.id)).text();
    const media = await (await call('/_matrix/client/v1/media/download/' + expected.mxc.slice(6))).text();
    assert.equal(media, vault);
    const [file] = await openPackage(vault, secret);
    assert.equal(file.name, 'restore.txt');
    assert.equal(Buffer.from(file.bytes).toString(), 'synthetic native restore');
    console.log('Restored both PostgreSQL databases, Synapse signing key, media and decryptable Vault ciphertext on an isolated stack.');
  }
} finally {
  await fetch(origin + '/_matrix/client/v3/logout', { method: 'POST', headers: { Authorization: authorization } });
}
