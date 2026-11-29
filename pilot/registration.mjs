import { RequestError } from './store.mjs';

export async function registerAccount(upstream, mode, input, clientIP, request = fetch) {
  const { username, password, invitation } = input ?? {};
  if (typeof username !== 'string' || !/^[a-z0-9][a-z0-9._=-]{2,47}$/.test(username) || username.startsWith('idp_')) {
    throw new RequestError(400, 'Use 3–48 lowercase letters, digits, dots, underscores, equals signs or hyphens.');
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128 || password.trim().length === 0) {
    throw new RequestError(400, 'Use a password with 12–128 characters.');
  }
  if (mode === 'invite' && (typeof invitation !== 'string' || !/^[A-Za-z0-9._~-]{1,64}$/.test(invitation))) {
    throw new RequestError(400, 'Enter a valid invitation code.');
  }
  const account = { username, password, inhibit_login: true };
  const registration = new URL('/_matrix/client/v3/register', upstream);
  const send = auth => request(registration, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': clientIP },
    body: JSON.stringify({ ...account, ...(auth && { auth }) }),
    signal: AbortSignal.timeout(8000), redirect: 'error',
  });
  const type = mode === 'invite' ? 'm.login.registration_token' : 'm.login.dummy';
  let response = await send();
  let result = await response.json();
  if (response.status === 401 && typeof result.session === 'string') {
    const session = result.session;
    const stages = result.flows?.map(flow => flow.stages).find(stages => Array.isArray(stages) && stages[0] === type &&
      (stages.length === 1 || (mode === 'invite' && stages.length === 2 && stages[1] === 'm.login.dummy')));
    for (const stage of stages ?? []) {
      response = await send({ type: stage, session, ...(stage === 'm.login.registration_token' && { token: invitation }) });
      result = await response.json();
      if (response.ok && typeof result.user_id === 'string') return { username };
      if (response.status !== 401 || !result.completed?.includes(stage)) break;
    }
  }
  if (result.errcode === 'M_USER_IN_USE') throw new RequestError(409, 'This username is unavailable.');
  if (response.status === 429) throw new RequestError(429, 'Too many requests. Wait a minute and retry.');
  if (response.status === 401 || response.status === 403) throw new RequestError(403, 'Registration could not be authorized. Check your invitation.');
  throw new RequestError(502, 'Account registration is temporarily unavailable.');
}
