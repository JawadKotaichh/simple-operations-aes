import { createHash, randomBytes } from 'node:crypto';
import { RequestError } from './store.mjs';

const codePattern = /^[\w-]{1,256}$/;
const noncePattern = /^[\w-]{43}$/;
const callback = '/auth/github/callback';
const randomNonce = () => randomBytes(32).toString('base64url');

export function readCookie(req, name) {
  return (req.headers.cookie ?? '').split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(name + '='))?.slice(name.length + 1);
}

export function sessionCookie(origin) {
  const secure = origin.startsWith('https:');
  const suffix = '; Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
  const name = secure ? '__Host-hexfield' : 'hexfield';
  return {
    read(req) {
      const token = readCookie(req, name);
      return noncePattern.test(token ?? '') ? token : undefined;
    },
    set: (token = '') => name + '=' + token + '; Max-Age=' + (token ? 604800 : 0) + suffix,
  };
}

export function createGithubSignIn({ clientId, clientSecret, request = fetch }) {
  function cookie(origin, value = '') {
    const secure = origin.startsWith('https:');
    return (secure ? '__Host-hexfield-oauth=' : 'hexfield-oauth=') + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      (value ? '600' : '0') + (secure ? '; Secure' : '');
  }
  return {
    begin(origin, intent) {
      const state = randomNonce();
      const verifier = randomNonce();
      const url = new URL('https://github.com/login/oauth/authorize');
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: origin + callback, state, scope: '',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
      return { url: url.href, cookie: cookie(origin, [state, verifier, intent].join('.')) };
    },
    expire: cookie,
    async finish(req, url) {
      const name = url.protocol === 'https:' ? '__Host-hexfield-oauth' : 'hexfield-oauth';
      const [state, verifier, intent] = (readCookie(req, name) ?? '').split('.');
      const code = url.searchParams.get('code');
      if (!noncePattern.test(state ?? '') || !noncePattern.test(verifier ?? '') ||
          url.searchParams.get('state') !== state || !codePattern.test(code ?? '')) {
        throw new RequestError(400, 'Invalid or expired GitHub sign-in. Start again.');
      }
      const response = await request('https://github.com/login/oauth/access_token', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code,
          redirect_uri: url.origin + callback, code_verifier: verifier }),
      });
      const token = response.ok ? (await response.json()).access_token : null;
      if (typeof token !== 'string' || !token) throw new RequestError(502, 'GitHub sign-in failed. Try again.');
      const profile = await request('https://api.github.com/user', {
        redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'User-Agent': 'HEXFIELD' },
      });
      const user = profile.ok ? await profile.json() : {};
      if (!Number.isSafeInteger(user.id) || user.id <= 0 || !/^[\w-]{1,100}$/.test(user.login ?? '')) {
        throw new RequestError(502, 'GitHub profile unavailable. Try again.');
      }
      return { id: String(user.id), login: user.login, intent };
    },
  };
}
