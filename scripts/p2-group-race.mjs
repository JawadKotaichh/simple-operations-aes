import assert from 'node:assert/strict';

const [account, ...invitees] = (process.env.PILOT_TEST_ACCOUNTS ?? '').split(',');
const password = process.env.PILOT_TEST_ALICE_PASSWORD;
assert.ok(account && password && invitees.length === 3, 'Configure four fresh synthetic accounts and MAX_GROUP_PARTICIPANTS=3.');
const origin = 'http://127.0.0.1:4174';
const root = '/_matrix/client/v3';
const policy = await (await fetch(origin + '/api/policy')).json();
assert.equal(policy.maxParticipants, 3);
async function post(path, data, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  return fetch(origin + root + path, { method: 'POST', headers, body: JSON.stringify(data), signal: AbortSignal.timeout(10_000) });
}
const login = await post('/login', {
  type: 'm.login.password', identifier: { type: 'm.id.user', user: account },
  password, initial_device_display_name: 'Synthetic group race',
});
assert.equal(login.status, 200);
const { access_token: token } = await login.json();
try {
  const created = await post('/createRoom', { preset: 'private_chat', visibility: 'private', name: 'Group capacity fixture' }, token);
  assert.equal(created.status, 200);
  const room = '/rooms/' + encodeURIComponent((await created.json()).room_id);
  const responses = await Promise.all(invitees.map(username => post(room + '/invite', { user_id: '@' + username + ':hexfield.local' }, token)));
  assert.deepEqual(responses.map(reply => reply.status).sort(), [200, 200, 403]);
  const membership = await fetch(origin + root + room + '/members?membership=invite', {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10_000),
  });
  assert.equal(membership.status, 200);
  assert.equal((await membership.json()).chunk.length, 2);
  console.log('Passed concurrent group invitations at the configured participant limit.');
} finally { await post('/logout', {}, token); }
