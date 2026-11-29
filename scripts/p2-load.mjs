import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { buildPackage } from '../src/aesx-draft.js';

const origin = 'http://127.0.0.1:4174';
const events = new Map();
let retries = 0;
let failures = 0;
const clients = [];
const payload = await buildPackage([{ name: 'load.bin', type: 'file', bytes: crypto.getRandomValues(new Uint8Array(65_536)) }], {
  mode: 'key', secret: '00112233445566778899AABBCCDDEEFF',
});

async function metrics() {
  const response = await fetch(origin + '/internal/metrics', { signal: AbortSignal.timeout(5000) });
  assert.equal(response.ok, true);
  return response.json();
}

async function request(operation, path, { token, method = 'GET', body, json = false, revision, attempts = 6 } = {}) {
  const started = performance.now();
  const headers = { ...(token && { Authorization: 'Bearer ' + token }), ...(revision && { 'If-Match': String(revision) }),
    ...(body !== undefined && { 'Content-Type': json ? 'application/json' : 'application/octet-stream' }) };
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const response = await fetch(origin + path, { method, body: json ? JSON.stringify(body) : body, headers, signal: AbortSignal.timeout(15_000) });
    if (response.status === 503 && attempt + 1 !== attempts) {
      await response.body?.cancel();
      retries += 1;
      await delay(30 * (attempt + 1));
      continue;
    }
    const result = await response.text();
    if (!events.has(operation)) events.set(operation, []);
    events.get(operation).push(performance.now() - started);
    if (!response.ok) failures += 1;
    assert.ok(response.ok, `${operation} returned HTTP ${response.status}`);
    return result;
  }
}

const count = 32;
const concurrent = 4;
const start = performance.now();
try {
  for (const label of ['ALICE', 'BOB']) {
    const user = process.env['PILOT_TEST_' + label];
    const password = process.env['PILOT_TEST_' + label + '_PASSWORD'];
    if (!user || !password) throw new Error('Supply two disposable test accounts.');
    const reply = await request('login', '/_matrix/client/v3/login', { method: 'POST', json: true,
      body: { type: 'm.login.password', identifier: { type: 'm.id.user', user }, password } });
    clients.push(JSON.parse(reply).access_token);
  }
  const before = await metrics();
  const workStarted = performance.now();
  await Promise.all(Array.from({ length: concurrent }, async (_, worker) => {
    const token = clients[worker % 2];
    for (let index = worker; index < count; index += concurrent) {
      if (index % 3 === 0) {
        const link = JSON.parse(await request('share_create', '/api/links?hours=1&requests=1', { token, method: 'POST', body: payload }));
        try {
          assert.equal(await request('share_redeem', '/api/redeem', { method: 'POST', body: link.token }), payload);
        } finally { await request('share_revoke', '/api/links/' + link.id, { token, method: 'DELETE' }); }
      } else {
        const row = JSON.parse(await request('vault_write', '/api/vault?kind=package', { token, method: 'POST', body: payload }));
        try { assert.equal(await request('vault_read', '/api/vault/' + row.id, { token }), payload); }
        finally { await request('vault_remove', '/api/vault/' + row.id, { token, method: 'DELETE', revision: row.revision }); }
      }
    }
  }));
  const operations = [...events.values()].reduce((sum, samples) => sum + samples.length, 0) - clients.length;
  const durationMs = Math.round(performance.now() - workStarted);
  const after = await metrics();
  const latency = Object.fromEntries([...events].map(([operation, samples]) => {
    const sorted = samples.sort((left, right) => left - right);
    const percentile = percent => Number(sorted[Math.ceil(sorted.length * percent) - 1].toFixed(1));
    return [operation, { count: sorted.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95) }];
  }));
  console.log(JSON.stringify({ operations, concurrent, durationMs, elapsedMs: Math.round(performance.now() - start),
    requestsPerSecond: Number((1000 * operations / durationMs).toFixed(1)), retries, failures, latency,
    gateway: { startRssBytes: before.process.rssBytes, endRssBytes: after.process.rssBytes,
      cpuMicros: after.process.cpuUserMicros - before.process.cpuUserMicros + after.process.cpuSystemMicros - before.process.cpuSystemMicros,
      database: after.database } }));
} finally {
  for (const token of clients) {
    await request('logout', '/_matrix/client/v3/logout', { token, method: 'POST', json: true, body: {} });
  }
}
