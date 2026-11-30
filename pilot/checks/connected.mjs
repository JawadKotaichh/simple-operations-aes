import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { workshopValue } from '../../src/workshop-sync.js';
import { createPilotServer } from '../server.mjs';
import { createGithubSignIn } from '../github.mjs';
import { openStore } from '../store.mjs';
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

test('GitHub OAuth checks state and PKCE and enrolls revocable local sessions', async () => {
  const policy = { ...loadPolicy({}), maxDevices: 2 };
  const store = openStore(':memory:', policy);
  let challenge;
  let profile = { id: 123, login: 'alice' };
  let exchanges = 0;
  const github = createGithubSignIn({ clientId: 'fixture-client', clientSecret: 'fixture-secret', async request(url, options) {
    if (url === 'https://github.com/login/oauth/access_token') {
      exchanges += 1;
      assert.equal(options.body.get('client_secret'), 'fixture-secret');
      assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'), challenge);
      return Response.json({ access_token: 'fixture-provider-token' });
    }
    assert.equal(url, 'https://api.github.com/user');
    assert.equal(options.headers.Authorization, 'Bearer fixture-provider-token');
    return Response.json(profile);
  } });
  const gateway = createPilotServer({ store, policy, github });
  const origin = await local(gateway);
  const call = (path, options) => fetch(new URL(path, origin), { redirect: 'manual', ...options });
  async function begin() {
    const response = await call('/auth/github?from=workshop');
    assert.equal(response.status, 302);
    const authorization = new URL(response.headers.get('Location'));
    assert.equal(authorization.origin, 'https://github.com');
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(authorization.searchParams.get('scope'), '');
    assert.equal(authorization.searchParams.get('redirect_uri'), new URL('/auth/github/callback', origin).href);
    challenge = authorization.searchParams.get('code_challenge');
    const raw = response.headers.get('Set-Cookie');
    assert.match(raw, /HttpOnly; SameSite=Lax; Max-Age=600/);
    return { state: authorization.searchParams.get('state'), cookie: raw.split(';')[0] };
  }
  function callback(flow, state = flow.state) {
    return call('/auth/github/callback?' + new URLSearchParams({ code: 'fixture-code', state }), {
      headers: { Cookie: flow.cookie, 'Sec-Fetch-Site': 'cross-site' },
    });
  }
  async function signIn() {
    const response = await callback(await begin());
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('Location'), '/connected#workshop');
    const cookies = response.headers.getSetCookie();
    assert.match(cookies[1], /HttpOnly; SameSite=Lax/);
    assert.doesNotMatch(cookies[1], /fixture-provider-token/);
    const cookie = cookies[1].split(';')[0];
    const session = await (await call('/api/session', { headers: { Cookie: cookie } })).json();
    return { session, headers: { Cookie: cookie, 'X-HEXFIELD-SESSION': session.id } };
  }
  try {
    assert.equal((await call('/lab')).status, 200);
    assert.equal((await call('/connected')).status, 200);
    assert.equal((await call('/_matrix/client/versions')).status, 404);
    const bad = await callback(await begin(), 'wrong-state');
    assert.equal(bad.headers.get('Location'), '/connected?login=failed');
    assert.equal(exchanges, 0);
    assert.equal(await (await call('/api/session')).json(), null);
    const first = await signIn();
    profile = { ...profile, login: 'alice-renamed' };
    const second = await signIn();
    assert.equal(first.session.accountId, second.session.accountId);
    assert.notEqual(first.session.id, second.session.id);
    assert.equal(second.session.login, 'alice-renamed');
    assert.equal((await callback(await begin())).headers.get('Location'), '/connected?login=limit');
    assert.equal((await call('/api/files', { headers: { ...first.headers, 'X-HEXFIELD-SESSION': second.session.id } })).status, 401);
    assert.equal((await call('/api/sessions', { headers: second.headers })).status, 200);
    assert.equal((await call('/api/sessions/others', { method: 'DELETE', headers: { ...second.headers, Origin: 'https://example.invalid' } })).status, 403);
    assert.equal((await call('/api/sessions/others', { method: 'DELETE', headers: second.headers })).status, 204);
    assert.equal((await call('/api/files', { headers: first.headers })).status, 401);
    await store.write(second.session.accountId, { kind: 'package', payload: bytes });
    assert.equal((await call('/api/account', { method: 'DELETE', headers: second.headers })).status, 204);
    assert.equal((await call('/api/files', { headers: second.headers })).status, 401);
    assert.equal(await store.usage(second.session.accountId), 0);
    assert.notEqual((await signIn()).session.accountId, second.session.accountId);
  } finally {
    await shutdown(gateway);
    await store.close();
  }
});
