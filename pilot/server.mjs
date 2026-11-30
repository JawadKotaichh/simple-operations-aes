import { createServer, request as upstreamRequest } from 'node:http';
import { isIP } from 'node:net';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { inspectPackage, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { loadPolicy } from './policy.mjs';
import { openPostgresStore, openStore, RequestError } from './store.mjs';
import { registerAccount } from './registration.mjs';
import { appPagePaths } from '../src/navigation.js';

const uuid = /^\/[0-9a-f-]{36}$/;
const tokenPattern = /^[\w-]{43}$/;
const kinds = new Set(['package', 'experiment', 'progress']);
const reserved = new Set(['host', 'origin', 'cookie', 'referer', 'connection', 'transfer-encoding', 'accept-encoding', 'forwarded', 'x-real-ip', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host']);
const accountRoutes = new Map([
  ['/_matrix/client/versions', ['GET']],
  ['/login', ['GET', 'POST']],
  ['/account/whoami', ['GET']],
  ['/account/password', ['POST']],
  ['/account/deactivate', ['POST']],
  ['/devices', ['GET']],
  ['/delete_devices', ['POST']],
  ['/logout', ['POST']],
]);
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/client.js', ['dist/client.js', 'text/javascript; charset=utf-8']],
]);
const workshopFiles = new Map([
  ...appPagePaths.map(path => [path, 'index.html']),
  ...['style.css', 'sw.js', 'src/app.js', 'src/navigation.js', 'src/workshop-sync.js', 'src/exercises.js',
    'src/aes.js', 'src/aesx-draft.js', 'src/protect-preview.js'].map(path => ['/' + path, path]),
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

function proxyMatrix(req, res, url, upstream, { onResponse, issuer, clientIP } = {}) {
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => !reserved.has(key)));
  if (isIP(clientIP ?? '')) headers['x-forwarded-for'] = clientIP;
  headers['x-forwarded-proto'] = url.protocol.slice(0, -1);
  if (issuer) {
    headers.host = req.headers.host;
    if (req.headers.cookie) headers.cookie = req.headers.cookie;
  }
  const target = upstreamRequest(upstream, { path: url.pathname + url.search, method: req.method, headers }, async peer => {
    try { await onResponse?.(peer.statusCode); }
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
  authenticate,
  issuer,
  oidcLogout,
  publicOrigin,
  workshopOrigin = 'http://127.0.0.1:4173',
  registrationMode = 'invite',
  log = () => {},
} = {}) {
  const rates = new Map();
  let pendingUploads = 0;
  let pendingLogins = 0;
  let loginQueue = Promise.resolve();
  const requestMetrics = new Map();

  function rateLimit(key, limit) {
    const minute = Math.floor(Date.now() / 60_000);
    if (rates.minute !== minute) {
      rates.clear();
      rates.minute = minute;
    }
    reject(rates.size >= 2000 && !rates.has(key), 429, 'Service is busy. Wait a minute and retry.');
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
    reject(await store.retired(result.user_id), 403, 'This account was deleted.');
    return result;
  }
  const owner = async req => (await identity(req)).user_id;

  async function useUpload(req, operation, maxBytes) {
    reject(pendingUploads >= 2, 503, 'Uploads are busy. Try again.');
    pendingUploads += 1;
    try {
      return await operation(await readPackage(req, maxBytes));
    } finally {
      pendingUploads -= 1;
    }
  }

  const server = createServer({ requestTimeout: 30_000 }, async (req, res) => {
    const started = performance.now();
    let operation = 'http';
    res.once('finish', () => {
      const durationMs = Math.round(performance.now() - started);
      const key = operation + ':' + Math.floor(res.statusCode / 100) + 'xx';
      const current = requestMetrics.get(key) ?? { requests: 0, totalDurationMs: 0 };
      current.requests += 1;
      current.totalDurationMs += durationMs;
      requestMetrics.set(key, current);
      log('request', { operation, status: res.statusCode, durationMs });
    });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
    try {
      if (req.url === '/internal/metrics' && req.method === 'GET' && req.socket.remoteAddress === '127.0.0.1' &&
          req.headers.host === '127.0.0.1:' + req.socket.localPort && !req.headers.origin && !req.headers['sec-fetch-site']) {
        operation = 'metrics';
        const { rss, heapUsed } = process.memoryUsage();
        const { user, system } = process.cpuUsage();
        writeJson(res, { database: store.databaseMetrics(), storage: await store.storageMetrics(),
          process: { rssBytes: rss, heapUsedBytes: heapUsed, cpuUserMicros: user, cpuSystemMicros: system },
          pendingLogins, pendingUploads, requests: Object.fromEntries(requestMetrics) });
        return;
      }
      const address = req.socket.localPort;
      const host = publicOrigin?.host ?? '127.0.0.1:' + address;
      reject(req.headers.host !== host, 403, 'Unexpected request host.');
      const origin = publicOrigin?.origin ?? 'http://' + host;
      const proxyAddress = publicOrigin && req.headers['x-real-ip'];
      const clientIP = typeof proxyAddress === 'string' && isIP(proxyAddress) ? proxyAddress : req.socket.remoteAddress;
      reject(!req.url?.startsWith('/') || req.url.startsWith('//'), 400, 'Invalid request target.');
      const url = new URL(req.url, origin);
      const path = url.pathname;
      const method = req.method;
      reject([...path.matchAll(/%([a-f\d]{2})/gi)].some(([, hex]) => /[A-Za-z0-9._~-]/.test(String.fromCharCode(Number.parseInt(hex, 16)))),
        400, 'Use canonical request paths.');
      if (method === 'GET' && path.startsWith('/workshop/')) {
        const below = path.slice('/workshop'.length);
        const file = workshopFiles.get(below) ?? workshopFiles.get(below.replace(/\/index\.html$/, '').replace(/\/$/, '') || '/');
        reject(!file, 404, 'Workshop resource unavailable.');
        const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript';
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self'; img-src 'self' data: blob:; form-action 'none'; frame-ancestors 'self'; base-uri 'none'");
        const content = await readFile(join(import.meta.dirname, 'dist/workshop', file));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(content);
        return;
      }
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
        proxyMatrix(req, res, url, upstream, { issuer, clientIP });
        return;
      }
      reject(req.headers.origin && req.headers.origin !== origin, 403, 'Origin denied.');
      const landingNavigation = !req.headers.origin && method === 'GET' && path === '/' && req.headers['sec-fetch-mode'] === 'navigate';
      reject(!landingNavigation && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']), 403, 'Origin denied.');

      if (path.startsWith('/_matrix/')) {
        const accountPath = path.replace(/^\/_matrix\/client\/v3(?=\/)/, '');
        const accountEndpoint = accountRoutes.get(accountPath)?.includes(method) ||
          (method === 'DELETE' && /^\/devices\/[^/]+$/.test(accountPath) && !/%2f|%5c/i.test(accountPath));

        reject(url.searchParams.has('access_token'), 400, 'Use the Authorization header.');
        reject(/^\/_matrix\/client\/[^/]+\/register(?:\/|$)/.test(path), 403, 'Register through HEXFIELD.');
        reject(!accountEndpoint, 404, 'Account route unavailable.');
        if (accountPath === '/account/deactivate') {
          const user = await owner(req);
          proxyMatrix(req, res, url, upstream, { clientIP, onResponse: async code => {
            if (code >= 200 && code < 300) await store.retire(user);
          } });
          return;
        }
        if (accountPath === '/login' && method === 'POST') {
          operation = 'login';
          rateLimit('login:' + clientIP, 20);
          reject(pendingLogins >= 20, 503, 'Sign-ins are busy. Try again.');
          pendingLogins += 1;
          const previous = loginQueue;
          let release;
          loginQueue = new Promise(resolve => { release = () => { pendingLogins -= 1; resolve(); }; });
          await previous;
          if (res.destroyed) {
            release();
            return;
          }
          res.once('close', release);
          proxyMatrix(req, res, url, upstream, { clientIP });
          return;
        }
        proxyMatrix(req, res, url, upstream, { clientIP });
        return;
      }
      if (method === 'GET' && staticFiles.has(path)) {
        const [name, type] = staticFiles.get(path);
        let data = await readFile(join(import.meta.dirname, name));
        if (path === '/') data = Buffer.from(data.toString().replaceAll('http://127.0.0.1:4173/', workshopOrigin + '/'));
        res.writeHead(200, { 'Content-Type': type }).end(data);
        return;
      }
      if (method === 'GET' && path === '/api/policy') {
        writeJson(res, { ...policy, matrixName, workshopOrigin, registrationMode,
          embeddedWorkshop: true, passkeyProvider: Boolean(issuer), oidcLogout });
        return;
      }
      if (method === 'POST' && path === '/api/register') {
        operation = 'registration';
        reject(registrationMode === 'closed', 403, 'Account registration is closed.');
        reject(req.headers['content-type'] !== 'application/json', 415, 'Send an application/json request.');
        rateLimit('registration:' + clientIP, registrationMode === 'invite' ? 15 : 5);
        rateLimit('registration-total', 60);
        writeJson(res, await registerAccount(upstream, registrationMode, await smallJson(req), clientIP), 201);
        return;
      }
      if (method === 'GET' && path === '/livez') {
        writeJson(res, { status: 'ok' });
        return;
      }
      if (method === 'GET' && ['/healthz', '/readyz'].includes(path)) {
        operation = 'readiness';
        rateLimit('readiness:' + clientIP, 30);
        rateLimit('readiness-total', 120);
        const response = await fetch(new URL('/_matrix/client/versions', upstream), {
          signal: AbortSignal.timeout(2500), redirect: 'error',
        });
        reject(!response.ok, 503, 'Matrix service unavailable.');
        await store.healthy();
        writeJson(res, { status: 'ok' });
        return;
      }
      if (method === 'POST' && path === '/api/redeem') {
        reject(req.headers['content-length'] !== '43', 400, 'Invalid link.');
        const pieces = [];
        for await (const chunk of req) pieces.push(chunk);
        const token = Buffer.concat(pieces).toString('latin1');
        reject(!tokenPattern.test(token), 400, 'Invalid link.');
        rateLimit('redeem', 60);
        download(res, await store.redeem(token));
        return;
      }
      reject(!/^\/api\/(vault|links|data|workshop)(\/|$)/.test(path), 404, 'Page unavailable.');
      rateLimit('api-ip:' + clientIP, 720);
      rateLimit('api-total', 6000);
      const user = await owner(req);
      rateLimit('api-user:' + user, 360);
      const category = /^\/api\/workshop\/(progress|experiment|preferences)$/.exec(path)?.[1];
      if (category && method === 'GET') {
        writeJson(res, await store.workshop(user, 'workshop-' + category) ?? null);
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
      if (['vault', 'links', 'data'].includes(area)) operation = area;
      reject(extra !== undefined || (id && !uuid.test('/' + id)), 404, 'Resource unavailable.');
      if (area === 'vault') {
        if (!id && method === 'GET') writeJson(res, { records: await store.list(user), bytes: await store.usage(user) });
        else if (id && action === 'versions' && method === 'GET') writeJson(res, await store.versions(user, id));
        else if (id && !action && method === 'GET') {
          const revision = url.searchParams.get('revision');
          download(res, await store.read(user, id, revision === null ? undefined : integer(revision, 1, Number.MAX_SAFE_INTEGER)));
        } else if ((!id && method === 'POST') || (id && !action && method === 'PUT')) {
          const kind = url.searchParams.get('kind');
          reject(!kinds.has(kind), 400, 'Invalid Vault category.');
          const expected = id ? integer(req.headers['if-match'] ?? null, 1, Number.MAX_SAFE_INTEGER - 1) : undefined;
          const saved = await useUpload(req, payload => store.write(user, { id, expected, kind, payload }));
          writeJson(res, saved, id ? 200 : 201);
        } else if (id && !action && method === 'DELETE') {
          await store.remove(user, id, integer(req.headers['if-match'] ?? null, 1, Number.MAX_SAFE_INTEGER));
          res.writeHead(204).end();
        } else throw new RequestError(404, 'Vault resource unavailable.');
      } else if (area === 'links') {
        if (!id && method === 'GET') writeJson(res, await store.links(user));
        else if (!id && method === 'POST') {
          const hours = integer(url.searchParams.get('hours') ?? String(policy.shareHours), 1, policy.maxShareHours);
          const limit = url.searchParams.get('requests');
          writeJson(res, await useUpload(req, payload => store.createLink(user, payload, hours, limit === null ? null : integer(limit, 1, 100))), 201);
        } else if (id && !action && method === 'DELETE') {
          await store.revoke(user, id);
          res.writeHead(204).end();
        } else if (id && action === 'history' && ['GET', 'DELETE'].includes(method)) {
          writeJson(res, await store.history(user, id, method === 'DELETE'));
        } else throw new RequestError(404, 'Share resource unavailable.');
      } else if (area === 'data' && !id && method === 'DELETE') {
        await store.clear(user);
        res.writeHead(204).end();
      } else throw new RequestError(404, 'Resource unavailable.');
    } catch (error) {
      if (res.destroyed || res.headersSent) res.destroy();
      else writeJson(res, { error: error instanceof RequestError ? error.message : 'Pilot service unavailable.' }, error instanceof RequestError ? error.status : 503);
    }
  });
  return server;
}

export async function reconcileDeactivations(store, directory, matrixName = 'hexfield.local') {
  for (const name of await readdir(directory)) {
    if (!/^[\da-f]{32}\.json$/.test(name)) continue;
    const path = join(directory, name);
    const { user } = JSON.parse(await readFile(path, 'utf8'));
    if (typeof user !== 'string' || !/^@[^\s:]{1,255}:/.test(user) || user.slice(user.indexOf(':') + 1) !== matrixName) {
      throw new Error('Invalid local account deactivation record.');
    }
    await store.retire(user);
    await unlink(path);
  }
}

if (process.argv[1] && join(process.argv[1]) === join(import.meta.filename)) {
  const production = process.env.HEXFIELD_PRODUCTION === '1';
  if (!production && process.env.HEXFIELD_PILOT !== '1') throw new Error('Configure HEXFIELD_PILOT or HEXFIELD_PRODUCTION first.');
  const registrationMode = process.env.PILOT_REGISTRATION ?? 'invite';
  if (!['closed', 'invite', 'public'].includes(registrationMode)) throw new Error('Invalid registration mode.');
  const matrixName = process.env.PILOT_MATRIX_NAME ?? 'hexfield.local';
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(matrixName)) throw new Error('Configure a valid Matrix server name.');
  const log = (event, details) => console.log(JSON.stringify({ event, ...details }));
  const dbURL = process.env.PILOT_GATEWAY_DATABASE_URL;
  const publicOrigin = process.env.PILOT_PUBLIC_ORIGIN && new URL(process.env.PILOT_PUBLIC_ORIGIN);
  if (publicOrigin && (publicOrigin.protocol !== 'https:' || publicOrigin.origin !== process.env.PILOT_PUBLIC_ORIGIN)) {
    throw new Error('Configure an HTTPS gateway origin.');
  }
  const workshop = process.env.PILOT_WORKSHOP_URL && new URL(process.env.PILOT_WORKSHOP_URL);
  if (workshop && (workshop.protocol !== 'https:' || workshop.username || workshop.password || workshop.search || workshop.hash ||
      !/^(?:\/[A-Za-z0-9_-]+)*\/?$/.test(workshop.pathname))) throw new Error('Configure an HTTPS workshop URL.');
  const workshopOrigin = (workshop?.href ?? (publicOrigin ? publicOrigin.origin + '/workshop' : undefined))?.replace(/\/$/, '');
  if (production && (!publicOrigin || !dbURL || !process.env.PILOT_ACCOUNT_LIFECYCLE || matrixName === 'hexfield.local')) {
    throw new Error('Production requires an HTTPS origin, Matrix name, PostgreSQL and an account lifecycle directory.');
  }
  const policy = loadPolicy();
  const store = dbURL ? await openPostgresStore(dbURL, policy) : openStore(process.env.PILOT_DB ?? join(import.meta.dirname, 'pilot.sqlite'), policy);
  await store.sweep();
  const cleanup = setInterval(async () => {
    try { await store.sweep(); } catch { log('retention_sweep_failed'); }
  }, 60_000).unref();
  const lifecycleDirectory = process.env.PILOT_ACCOUNT_LIFECYCLE;
  let reconciling = false;
  const lifecycle = lifecycleDirectory && setInterval(async () => {
    if (reconciling) return;
    reconciling = true;
    try { await reconcileDeactivations(store, lifecycleDirectory, matrixName); }
    catch { log('account_reconciliation_failed'); }
    finally { reconciling = false; }
  }, 2000).unref();
  const upstream = new URL(process.env.PILOT_UPSTREAM ?? 'http://127.0.0.1:8008');
  if (upstream.origin !== 'http://127.0.0.1:8008') throw new Error('Configure Synapse on the private loopback listener.');
  const port = Number(process.env.PILOT_PORT ?? 4174);
  const issuer = process.env.PILOT_OIDC_ISSUER ? new URL(process.env.PILOT_OIDC_ISSUER) : undefined;
  if (issuer && (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.hash || issuer.search)) {
    throw new Error('Configure an HTTPS OpenID Connect issuer.');
  }
  let oidcLogout;
  if (process.env.PILOT_OIDC_LOGOUT_URL) {
    oidcLogout = new URL(process.env.PILOT_OIDC_LOGOUT_URL);
    if (oidcLogout.origin !== issuer?.origin || oidcLogout.username || oidcLogout.password || oidcLogout.hash || oidcLogout.search ||
        !publicOrigin || !process.env.PILOT_OIDC_CLIENT_ID) throw new Error('Configure a same-issuer OIDC logout endpoint and client ID.');
    oidcLogout.searchParams.set('client_id', process.env.PILOT_OIDC_CLIENT_ID);
    oidcLogout.searchParams.set('post_logout_redirect_uri', publicOrigin.origin + '/');
  }
  const server = createPilotServer({ store, policy, upstream, issuer, oidcLogout, matrixName, publicOrigin, workshopOrigin,
    registrationMode, ...(production && { log }) });
  server.listen(port, '127.0.0.1', () => log('gateway_listening', { port: server.address().port }));
  function shutdown() {
    clearInterval(cleanup);
    clearInterval(lifecycle);
    server.close(() => { void store.close().catch(() => { process.exitCode = 1; }); });
    setTimeout(() => server.closeAllConnections(), 10_000).unref();
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
