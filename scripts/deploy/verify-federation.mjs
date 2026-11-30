import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const endpoint = index => 'https://localhost:' + (18448 + index) + '/_matrix/client/v3';
async function call(index, path, { method = 'GET', body, token } = {}) {
  const response = await fetch(endpoint(index) + path, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
  });
  const result = await response.json();
  assert.equal(response.ok, true, `${method} ${path.replace(/![^/]+/, 'room')} returned ${response.status} ${result.errcode ?? ''}`);
  return result;
}
const [alice, bob] = await Promise.all([0, 1].map(index => call(index, '/login', {
  method: 'POST', body: { type: 'm.login.password', identifier: { type: 'm.id.user', user: 'federation-' + index },
    password: 'synthetic-federation-' + index },
})));
const aliceToken = alice.access_token;
const bobToken = bob.access_token;
const { room_id: roomId } = await call(0, '/createRoom', {
  method: 'POST', token: aliceToken, body: { preset: 'private_chat', invite: [bob.user_id], creation_content: { 'm.federate': true } },
});
const room = encodeURIComponent(roomId);
for (let attempt = 0; ; attempt += 1) {
  const { rooms } = await call(1, '/sync?timeout=0', { token: bobToken });
  if (Object.hasOwn(rooms?.invite ?? {}, roomId)) break;
  assert.ok(attempt < 15, 'The peer did not receive the federated invite.');
  await delay(500);
}
await call(1, '/join/' + room, { method: 'POST', token: bobToken, body: {} });
const encryption = await call(1, '/rooms/' + room + '/state/m.room.encryption', { token: bobToken });
assert.equal(encryption.algorithm, 'm.megolm.v1.aes-sha2');
const history = await call(1, '/rooms/' + room + '/state/m.room.history_visibility', { token: bobToken });
assert.equal(history.history_visibility, 'joined');
const membership = await call(0, '/rooms/' + room + '/state/m.room.member/' + encodeURIComponent(bob.user_id), { token: aliceToken });
assert.equal(membership.membership, 'join');
await call(0, '/rooms/' + room + '/state/m.room.topic', {
  method: 'PUT', token: aliceToken, body: { topic: 'Synthetic remote room state' },
});
for (let attempt = 0; ; attempt += 1) {
  const state = await fetch(endpoint(1) + '/rooms/' + room + '/state/m.room.topic', {
    headers: { Authorization: 'Bearer ' + bobToken }, signal: AbortSignal.timeout(5000),
  });
  if (state.ok && (await state.json()).topic === 'Synthetic remote room state') break;
  await state.body?.cancel().catch(() => {});
  assert.ok(attempt < 30, 'The second homeserver did not receive remote room state.');
  await delay(500);
}
console.log('Two native Synapse homeservers validated TLS, federated an invite and join, and exchanged state in a private encrypted room.');
