import { createServer, request as upstreamRequest } from 'node:http';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { inspectPackage, MAX_FILE_BYTES, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { loadPolicy } from './policy.mjs';
import { openStore, RequestError } from './store.mjs';
import { createPushService, loadVapid } from './push.mjs';

const uuid = /^\/[0-9a-f-]{36}$/;
const tokenPattern = /^[\w-]{43}$/;
const kinds = new Set(['package', 'experiment', 'progress']);
const reserved = new Set(['host', 'origin', 'cookie', 'referer', 'connection', 'transfer-encoding', 'accept-encoding']);
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/client.js', ['dist/client.js', 'text/javascript; charset=utf-8']],
  ['/push-worker.js', ['push-worker.js', 'text/javascript; charset=utf-8']],
  ['/matrix_sdk_crypto_wasm_bg.wasm', ['dist/matrix_sdk_crypto_wasm_bg.wasm', 'application/wasm']],
]);

async function smallJson(req) {
  const size = integer(req.headers['content-length'] ?? null, 2, 8192);
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    reject(total > size, 413, 'Request exceeds its size limit.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new RequestError(400, 'Invalid JSON request.'); }
}

function reject(condition, status, message) {
  if (condition) throw new RequestError(status, message);
}

function integer(value, min, max) {
  const parsed = Number(value);
  reject(value === null || !/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < min || parsed > max, 400, 'Invalid numeric setting.');
  return parsed;
}

function writeJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}

function download(res, data) {
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': 'attachment; filename="hexfield.aesx"',
    'Content-Length': data.byteLength,
    'Accept-Ranges': 'none',
  }).end(data);
}

async function readPackage(req, maxBytes = MAX_PACKAGE_BYTES) {
  reject(req.headers['content-type'] !== 'application/octet-stream', 415, 'Send an AESX package.');
  const size = integer(req.headers['content-length'] ?? null, 1, maxBytes);
  const data = Buffer.alloc(size);
  let offset = 0;
  for await (const chunk of req) {
    reject(offset + chunk.length > size, 413, 'Package exceeds its size limit.');
    chunk.copy(data, offset);
    offset += chunk.length;
  }
  reject(offset !== size, 400, 'Incomplete upload.');
  try {
    const value = data.toString('latin1');
    if (!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){4}$/.test(value)) throw new Error();
    inspectPackage(value);
  } catch {
    throw new RequestError(400, 'Expected a compact AESX package.');
  }
  return data;
}

function proxyMatrix(req, res, url, upstream, elementOrigin, onResponse, issuer) {
  const fromElement = req.headers.origin === elementOrigin;
  if (fromElement) {
    res.setHeader('Access-Control-Allow-Origin', elementOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => !reserved.has(key)));
  if (issuer) {
    headers.host = req.headers.host;
    if (req.headers.cookie) headers.cookie = req.headers.cookie;
  }
  const target = upstreamRequest(upstream, { path: url.pathname + url.search, method: req.method, headers }, peer => {
    try { onResponse?.(peer.statusCode); }
    catch {
      peer.resume();
      writeJson(res, { error: 'Local account cleanup is pending.' }, 503);
      return;
    }
    const reply = {};
    for (const name of ['content-type', 'content-length', 'content-range', 'retry-after']) {
      if (peer.headers[name]) reply[name] = peer.headers[name];
    }
    if (issuer && peer.headers.location) {
      let location;
      try { location = new URL(peer.headers.location, url.origin); } catch { /* reject invalid redirect targets */ }
      if (!location || ![issuer.origin, url.origin].includes(location.origin) || location.username || location.password) {
        peer.resume();
        writeJson(res, { error: 'Unexpected sign-in redirect.' }, 502);
        return;
      }
      reply.location = location.href;
    }
    if (issuer && peer.headers['set-cookie']) reply['set-cookie'] = peer.headers['set-cookie'];
    // Matrix-origin media is always downloaded. Never render upstream media as HTML on the app origin.
    if (/\/(download|thumbnail)\//.test(url.pathname)) {
      reply['content-type'] = 'application/octet-stream';
      reply['content-disposition'] = 'attachment';
      reply['content-security-policy'] = "default-src 'none'; sandbox";
    }
    res.writeHead(peer.statusCode, reply);
    pipeline(peer, res).catch(() => res.destroy());
  });
  target.setTimeout(70_000, () => target.destroy());
  target.on('error', () => {
    if (res.headersSent) res.destroy();
    else writeJson(res, { error: 'Local Matrix server unavailable.' }, 502);
  });
  res.on('close', () => target.destroy());
  req.pipe(target);
}

export function createPilotServer({
  store,
  policy,
  upstream = new URL('http://127.0.0.1:8008'),
  matrixName = 'hexfield.local',
  elementOrigin = 'http://127.0.0.1:8080',
  authenticate,
  push,
  issuer,
} = {}) {
  const rates = new Map();
  let pendingUploads = 0;
  let loginQueue = Promise.resolve();

  function rateLimit(key, limit) {
    const minute = Math.floor(Date.now() / 60_000);
    if (rates.size > 2000 || rates.minute !== minute) {
      rates.clear();
      rates.minute = minute;
    }
    const count = (rates.get(key) ?? 0) + 1;
    rates.set(key, count);
    reject(count > limit, 429, 'Too many requests. Wait a minute and retry.');
  }

  async function identity(req) {
    const authorization = req.headers.authorization;
    reject(!/^Bearer [A-Za-z0-9._~+/=-]{1,1024}$/.test(authorization ?? ''), 401, 'Sign in to continue.');
    if (authenticate) return { user_id: await authenticate(authorization) };
    const response = await fetch(new URL('/_matrix/client/v3/account/whoami', upstream), {
      headers: { Authorization: authorization },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    reject(!response.ok, response.status >= 500 ? 502 : 401, 'Sign in to continue.');
    const result = await response.json();
    reject(result.is_guest || typeof result.user_id !== 'string' || !result.user_id.endsWith(':' + matrixName), 403, 'Local accounts only.');
    reject(store.retired(result.user_id), 403, 'This account was deleted.');
    return result;
  }
  const owner = async req => (await identity(req)).user_id;

  async function useUpload(req, operation, maxBytes) {
    reject(pendingUploads >= 2, 503, 'Uploads are busy. Try again.');
    pendingUploads += 1;
    try {
      return operation(await readPackage(req, maxBytes));
    } finally {
      pendingUploads -= 1;
    }
  }

  const server = createServer({ requestTimeout: 30_000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const notify = /^\/internal\/matrix-push\/([\w-]{43})$/.exec(req.url ?? '');
      if (push && notify && req.method === 'POST' && !req.headers.origin && !req.headers['sec-fetch-site'] &&
          push.accepts(req.socket.remoteAddress)) {
        rateLimit('matrix-push', 360);
        writeJson(res, await push.notify(notify[1], await smallJson(req)));
        return;
      }
      const address = req.socket.localPort;
      const host = '127.0.0.1:' + address;
      reject(req.headers.host !== host, 403, 'Use the loopback address shown at startup.');
      const origin = 'http://' + host;
      reject(!req.url?.startsWith('/') || req.url.startsWith('//'), 400, 'Invalid request target.');
      const url = new URL(req.url, origin);
      const path = url.pathname;
      const method = req.method;
      const ssoStart = /^\/_matrix\/client\/(?:v3|r0)\/login\/sso\/redirect\/oidc-hexfield$/.test(path);
      const ssoFallback = /^\/_matrix\/client\/(?:v3|r0)\/auth\/m\.login\.sso\/fallback\/web$/.test(path);
      const ssoCallback = path === '/_synapse/client/oidc/callback';
      if (issuer && (ssoStart || ssoFallback || ssoCallback) && method === 'GET') {
        if (ssoStart) {
          const target = url.searchParams.get('redirectUrl') ?? '';
          reject(!target.startsWith(origin + '/?sso=') || !/^[a-f\d]{32}$/.test(target.slice(origin.length + 6)),
            400, 'Invalid sign-in return address.');
        }
        reject(req.headers.origin && req.headers.origin !== origin && req.headers.origin !== issuer.origin, 403, 'Origin denied.');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
        rateLimit('sso', 30);
        proxyMatrix(req, res, url, upstream, elementOrigin, undefined, issuer);
        return;
      }
      const matrix = /^\/_matrix\/(client|media)\//.test(path) && !/%2f|%5c/i.test(path);
      const fromElement = matrix && req.headers.origin === elementOrigin;
      reject(req.headers.origin && req.headers.origin !== origin && !fromElement, 403, 'Origin denied.');
      const landingNavigation = !req.headers.origin && method === 'GET' && path === '/' && req.headers['sec-fetch-mode'] === 'navigate';
      reject(!fromElement && !landingNavigation && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']), 403, 'Origin denied.');

      if (matrix) {
        reject(url.searchParams.has('access_token'), 400, 'Use the Authorization header.');
        if (/^\/_matrix\/client\/[^/]+\/pushers\/set$/.test(path) && method === 'POST') {
          throw new RequestError(403, 'Set push preferences through HEXFIELD.');
        }
        if (/^\/_matrix\/client\/[^/]+\/account\/deactivate$/.test(path) && method === 'POST') {
          const user = await owner(req);
          proxyMatrix(req, res, url, upstream, elementOrigin, code => {
            if (code >= 200 && code < 300) store.retire(user);
          });
          return;
        }
        reject(/\/org\.matrix\.msc2697\.v2\/dehydrated_device$|\/dehydrated_device$/.test(path) && method === 'PUT',
          403, 'Use explicitly enrolled devices in the pilot.');
        if (/^\/_matrix\/client\/[^/]+\/login$/.test(path) && method === 'POST') {
          rateLimit('login', 20);
          const previous = loginQueue;
          let release;
          loginQueue = new Promise(resolve => { release = resolve; });
          await previous;
          if (res.destroyed) {
            release();
            return;
          }
          res.once('close', release);
          proxyMatrix(req, res, url, upstream, elementOrigin);
          return;
        }
        let releaseRejected;
        if (method === 'POST' || method === 'PUT') {
          const mediaMutation = /^\/_matrix\/(?:media\/[^/]+|client\/[^/]+\/media)\/(create|upload)(?:\/|$)/.test(path);
          const standardUpload = /^\/_matrix\/media\/(r0|v3)\/upload$/.test(path) && method === 'POST';
          if (mediaMutation) {
            reject(!standardUpload, 403, 'Use a synchronous pilot attachment upload.');
            reject(url.searchParams.has('filename') || req.headers['content-type'] !== 'application/octet-stream',
              415, 'Send only encrypted attachment bytes and omit the filename.');
            const user = await owner(req);
            rateLimit('media:' + user, 15);
            const size = integer(req.headers['content-length'] ?? null, 1, MAX_FILE_BYTES);
            const allocation = store.reserveMedia(user, size);
            releaseRejected = code => { if (code >= 400 && code < 500) store.releaseRejectedMedia(allocation); };
          }
        }
        proxyMatrix(req, res, url, upstream, elementOrigin, releaseRejected);
        return;
      }
      if (method === 'GET' && staticFiles.has(path)) {
        const [name, type] = staticFiles.get(path);
        const data = await readFile(join(import.meta.dirname, name));
        res.writeHead(200, { 'Content-Type': type }).end(data);
        return;
      }
      if (method === 'GET' && path === '/api/policy') {
        writeJson(res, { ...policy, matrixName, elementOrigin, pushKey: push?.publicKey, passkeyProvider: Boolean(issuer) });
        return;
      }
      if (method === 'GET' && path === '/healthz') {
        const response = await fetch(new URL('/_matrix/client/versions', upstream), {
          signal: AbortSignal.timeout(2500), redirect: 'error',
        });
        reject(!response.ok, 503, 'Matrix service unavailable.');
        store.healthy();
        writeJson(res, { status: 'ok' });
        return;
      }
      if (path === '/api/push' && push) {
        const user = await identity(req);
        reject(!user.device_id, 403, 'An enrolled device is required.');
        if (method === 'GET') writeJson(res, { enabled: push.enabled(user.user_id, user.device_id) });
        else if (method === 'PUT') {
          rateLimit('push-setup', 25);
          await push.enable(user.user_id, user.device_id, req.headers.authorization, await smallJson(req));
          res.writeHead(204).end();
        } else if (method === 'DELETE') {
          await push.disable(user.user_id, user.device_id, req.headers.authorization);
          res.writeHead(204).end();
        } else throw new RequestError(405, 'Push method unavailable.');
        return;
      }
      if (method === 'POST' && path === '/api/redeem') {
        reject(req.headers['content-length'] !== '43', 400, 'Invalid link.');
        const pieces = [];
        for await (const chunk of req) pieces.push(chunk);
        const token = Buffer.concat(pieces).toString('latin1');
        reject(!tokenPattern.test(token), 400, 'Invalid link.');
        rateLimit('redeem', 60);
        download(res, store.redeem(token));
        return;
      }
      reject(!path.startsWith('/api/'), 404, 'Page unavailable.');
      rateLimit('api', 360);
      const user = await owner(req);
      const category = /^\/api\/workshop\/(progress|experiment)$/.exec(path)?.[1];
      if (category && method === 'GET') {
        writeJson(res, store.workshop(user, 'workshop-' + category) ?? null);
        return;
      }
      if (category && method === 'PUT') {
        const kind = 'workshop-' + category;
        const expected = integer(req.headers['if-match'] ?? null, 0, Number.MAX_SAFE_INTEGER - 1);
        const expectedId = url.searchParams.get('id') ?? undefined;
        reject(expectedId !== undefined && !uuid.test('/' + expectedId), 400, 'Invalid workshop record ID.');
        writeJson(res, await useUpload(req, payload => store.write(user, { expected, expectedId, kind, payload }), 16_384));
        return;
      }
      const [, , area, id, action, extra] = path.split('/');
      reject(extra !== undefined || (id && !uuid.test('/' + id)), 404, 'Resource unavailable.');
      if (area === 'vault') {
        if (!id && method === 'GET') writeJson(res, { records: store.list(user), bytes: store.usage(user) });
        else if (id && action === 'versions' && method === 'GET') writeJson(res, store.versions(user, id));
        else if (id && !action && method === 'GET') {
          const revision = url.searchParams.get('revision');
          download(res, store.read(user, id, revision === null ? undefined : integer(revision, 1, Number.MAX_SAFE_INTEGER)));
        } else if ((!id && method === 'POST') || (id && !action && method === 'PUT')) {
          const kind = url.searchParams.get('kind');
          reject(!kinds.has(kind), 400, 'Invalid Vault category.');
          const expected = id ? integer(req.headers['if-match'] ?? null, 1, Number.MAX_SAFE_INTEGER - 1) : undefined;
          const saved = await useUpload(req, payload => store.write(user, { id, expected, kind, payload }));
          writeJson(res, saved, id ? 200 : 201);
        } else if (id && !action && method === 'DELETE') {
          store.remove(user, id, integer(req.headers['if-match'] ?? null, 1, Number.MAX_SAFE_INTEGER));
          res.writeHead(204).end();
        } else throw new RequestError(404, 'Vault resource unavailable.');
      } else if (area === 'links') {
        if (!id && method === 'GET') writeJson(res, store.links(user));
        else if (!id && method === 'POST') {
          const hours = integer(url.searchParams.get('hours') ?? String(policy.shareHours), 1, policy.maxShareHours);
          const limit = url.searchParams.get('requests');
          writeJson(res, await useUpload(req, payload => store.createLink(user, payload, hours, limit === null ? null : integer(limit, 1, 100))), 201);
        } else if (id && !action && method === 'DELETE') {
          store.revoke(user, id);
          res.writeHead(204).end();
        } else if (id && action === 'history' && ['GET', 'DELETE'].includes(method)) {
          writeJson(res, store.history(user, id, method === 'DELETE'));
        } else throw new RequestError(404, 'Share resource unavailable.');
      } else if (area === 'data' && !id && method === 'DELETE') {
        store.clear(user);
        res.writeHead(204).end();
      } else throw new RequestError(404, 'Resource unavailable.');
    } catch (error) {
      if (res.destroyed || res.headersSent) res.destroy();
      else writeJson(res, { error: error instanceof RequestError ? error.message : 'Pilot service unavailable.' }, error instanceof RequestError ? error.status : 503);
    }
  });
  return server;
}

export async function reconcileDeactivations(store, directory) {
  for (const name of await readdir(directory)) {
    if (!/^[\da-f]{32}\.json$/.test(name)) continue;
    const path = join(directory, name);
    const { user } = JSON.parse(await readFile(path, 'utf8'));
    if (typeof user !== 'string' || !/^@[^\s:]{1,255}:hexfield\.local$/.test(user)) {
      throw new Error('Invalid local account deactivation record.');
    }
    store.retire(user);
    await unlink(path);
  }
}

if (process.argv[1] && join(process.argv[1]) === join(import.meta.filename)) {
  if (process.env.HEXFIELD_PILOT !== '1') throw new Error('Set HEXFIELD_PILOT=1 for isolated synthetic-data testing.');
  const policy = loadPolicy();
  const store = openStore(process.env.PILOT_DB ?? join(import.meta.dirname, 'pilot.sqlite'), policy);
  store.sweep();
  const cleanup = setInterval(() => {
    try { store.sweep(); } catch { console.error('Ciphertext retention sweep failed.'); }
  }, 60_000).unref();
  const lifecycleDirectory = process.env.PILOT_ACCOUNT_LIFECYCLE;
  let reconciling = false;
  const lifecycle = lifecycleDirectory && setInterval(async () => {
    if (reconciling) return;
    reconciling = true;
    try { await reconcileDeactivations(store, lifecycleDirectory); }
    catch { console.error('Account deactivation reconciliation failed.'); }
    finally { reconciling = false; }
  }, 2000).unref();
  const upstream = new URL(process.env.PILOT_UPSTREAM ?? 'http://127.0.0.1:8008');
  const subject = process.env.PILOT_PUSH_SUBJECT;
  const push = subject && createPushService({
    store, upstream, subject, keys: await loadVapid(process.env.PILOT_VAPID_FILE ?? join(import.meta.dirname, 'vapid.json')),
    synapseAddress: '127.0.0.1',
    callbackRoot: 'http://127.0.0.1:4174/internal/matrix-push/',
  });
  const issuer = process.env.PILOT_OIDC_ISSUER ? new URL(process.env.PILOT_OIDC_ISSUER) : undefined;
  if (issuer && (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.hash || issuer.search)) {
    throw new Error('Configure an HTTPS OpenID Connect issuer.');
  }
  const server = createPilotServer({ store, policy, upstream, push, issuer });
  server.on('close', () => { clearInterval(cleanup); clearInterval(lifecycle); store.close(); });
  const port = Number(process.env.PILOT_PORT ?? 4174);
  server.listen(port, process.env.PILOT_BIND ?? '127.0.0.1', () => console.log('HEXFIELD pilot: http://127.0.0.1:' + server.address().port));
  process.once('SIGINT', () => server.close());
  process.once('SIGTERM', () => server.close());
}
