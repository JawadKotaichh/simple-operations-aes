import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectPackage, isSafeEntryName, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { RequestError } from './store.mjs';
import { sessionCookie } from './github.mjs';
import { appPagePaths } from '../src/navigation.js';

const uuid = /^\/[0-9a-f-]{36}$/;
const tokenPattern = /^[\w-]{43}$/;
const kinds = new Set(['package', 'experiment', 'progress']);
const connectedFiles = new Map([
  ...['client', 'account', 'file-storage-ui', 'protect-share', 'session', 'storage-ui', 'ui', 'workshop-ui']
    .map(name => ['/connected/' + name + '.mjs', name + '.mjs']),
]);
const workshopFiles = new Map([
  ...appPagePaths.map(path => [path, 'index.html']),
  ...['style.css', 'sw.js', 'src/app.js', 'src/navigation.js', 'src/workshop-sync.js', 'src/exercises.js',
    'src/aes.js', 'src/aesx-draft.js', 'src/secure.js', 'src/protect-preview.js', 'src/byte-motion.js',
    'src/baesball.js', 'src/baesball-field.js'].map(path => ['/' + path, path]),
]);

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

async function readPackage(req, maxBytes = MAX_PACKAGE_BYTES, access) {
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
  let mode;
  try {
    const value = data.toString('latin1');
    if (!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){4}$/.test(value)) throw new Error();
    mode = inspectPackage(value);
  } catch {
    throw new RequestError(400, 'Expected a compact AESX package.');
  }
  reject(access && mode !== access, 400, 'Use password encryption for File Storage.');
  return data;
}

export function createPilotServer({ store, policy, github, publicOrigin, workshopOrigin, log = () => {} }) {
  const rates = new Map();
  let pendingUploads = 0;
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

  async function useUpload(req, operation, maxBytes, access) {
    reject(pendingUploads >= 2, 503, 'Uploads are busy. Try again.');
    pendingUploads += 1;
    try {
      return await operation(await readPackage(req, maxBytes, access));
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
          pendingUploads, requests: Object.fromEntries(requestMetrics) });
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
      const userCookie = sessionCookie(origin);
      if (method === 'GET' && path === '/auth/github/callback') {
        operation = 'login';
        rateLimit('callback:' + clientIP, 20);
        rateLimit('callback-total', 200);
        reject(!github, 503, 'GitHub sign-in is unavailable.');
        res.setHeader('Set-Cookie', github.expire(origin));
        const fallback = url.searchParams.has('error') ? '/connected?login=cancelled' : '/connected?login=failed';
        if (url.searchParams.has('error')) {
          res.writeHead(303, { Location: fallback }).end();
          return;
        }
        try {
          const user = await github.finish(req, url);
          const token = await store.startSession(user.id, user.login, userCookie.read(req));
          const fragment = ['workshop', 'protect-link'].includes(user.intent) ? '#' + user.intent : '';
          res.writeHead(303, { Location: '/connected' + fragment, 'Set-Cookie': [github.expire(origin), userCookie.set(token)] }).end();
        } catch (error) {
          const limit = error instanceof RequestError && error.status === 409;
          res.writeHead(303, { Location: limit ? '/connected?login=limit' : fallback }).end();
        }
        return;
      }
      reject(req.headers.origin && req.headers.origin !== origin, 403, 'Origin denied.');
      const navigation = method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate';
      const pagePath = path.replace(/\/index\.html$/, '').replace(/\/$/, '') || '/';
      const connected = connectedFiles.get(path);
      const workshop = workshopFiles.get(path) ?? workshopFiles.get(pagePath);
      const publicPage = workshop === 'index.html';
      reject(!(navigation && publicPage) && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']), 403, 'Origin denied.');

      if (method === 'GET' && path === '/auth/github') {
        operation = 'login';
        rateLimit('login:' + clientIP, 20);
        reject(!github, 503, 'GitHub sign-in is unavailable.');
        const intent = url.searchParams.get('from');
        const flow = github.begin(origin, ['workshop', 'protect-link'].includes(intent) ? intent : '');
        res.writeHead(302, { Location: flow.url, 'Set-Cookie': flow.cookie }).end();
        return;
      }
      if (method === 'GET' && connected) {
        const content = await readFile(join(import.meta.dirname, connected));
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(content);
        return;
      }
      if (method === 'GET' && workshop) {
        const type = workshop.endsWith('.html') ? 'text/html' : workshop.endsWith('.css') ? 'text/css' : 'text/javascript';
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self'; img-src 'self' data: blob:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
        const content = await readFile(join(import.meta.dirname, '..', workshop));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(content);
        return;
      }
      if (method === 'GET' && path === '/api/policy') {
        writeJson(res, { ...policy, githubSignIn: Boolean(github), workshopOrigin: workshopOrigin ?? origin });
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
      reject(!/^\/api\/(session|sessions|account|files|vault|links|data|workshop)(\/|$)/.test(path), 404, 'Page unavailable.');
      rateLimit('api-ip:' + clientIP, 720);
      rateLimit('api-total', 6000);
      const token = userCookie.read(req);
      const session = token && await store.session(token);
      if (path === '/api/session' && method === 'GET') {
        writeJson(res, session ? { id: session.id, accountId: session.owner, login: session.login, created: session.created } : null);
        return;
      }
      reject(!session || req.headers['x-hexfield-session'] !== session.id, 401, 'Sign in to continue.');
      const user = session.owner;
      rateLimit('api-user:' + user, 360);
      if (path === '/api/session' && method === 'DELETE') {
        await store.endSession(user, session.id);
        res.writeHead(204, { 'Set-Cookie': userCookie.set() }).end();
        return;
      }
      if (path === '/api/sessions' && method === 'GET') {
        writeJson(res, await store.sessions(user));
        return;
      }
      if (path === '/api/sessions/others' && method === 'DELETE') {
        await store.endOtherSessions(user, session.id);
        res.writeHead(204).end();
        return;
      }
      const sessionId = path.slice('/api/sessions'.length);
      if (path.startsWith('/api/sessions/') && uuid.test(sessionId) && method === 'DELETE') {
        reject(sessionId.slice(1) === session.id, 400, 'Use Sign out to end this session.');
        await store.endSession(user, sessionId.slice(1));
        res.writeHead(204).end();
        return;
      }
      if (path === '/api/account' && method === 'DELETE') {
        reject(Date.now() - session.created > 15 * 60_000, 403, 'Sign out and back in to delete your account.');
        await store.retire(user);
        res.writeHead(204, { 'Set-Cookie': userCookie.set() }).end();
        return;
      }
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
      if (['files', 'vault', 'links', 'data'].includes(area)) operation = area;
      reject(extra !== undefined || (id && !uuid.test('/' + id)), 404, 'Resource unavailable.');
      if (area === 'files' && !action) {
        if (!id && method === 'GET') writeJson(res, await store.listFiles(user));
        else if (!id && method === 'POST') {
          let name;
          try { name = decodeURIComponent(req.headers['x-file-name'] ?? ''); }
          catch { throw new RequestError(400, 'Invalid file name.'); }
          reject(!isSafeEntryName(name), 400, 'Invalid file name.');
          const saved = await useUpload(req, payload => store.write(user, { kind: 'file', name, payload }), MAX_PACKAGE_BYTES, 'password');
          writeJson(res, { id: saved.id, name, updated: saved.updated }, 201);
        } else if (id && method === 'GET') download(res, await store.read(user, id, undefined, true));
        else if (id && method === 'DELETE') {
          await store.remove(user, id, 1, true);
          res.writeHead(204).end();
        } else throw new RequestError(404, 'File unavailable.');
      } else if (area === 'vault') {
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
