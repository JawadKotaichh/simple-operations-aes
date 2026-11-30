import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createGithubSignIn } from './pilot/github.mjs';
import { loadPolicy } from './pilot/policy.mjs';
import { createPilotServer } from './pilot/server.mjs';
import { openStore } from './pilot/store.mjs';

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Set PORT to a port from 0 to 65535.');

const configuredOrigin = process.env.HEXFIELD_PUBLIC_ORIGIN;
const publicOrigin = configuredOrigin && new URL(configuredOrigin);
if (publicOrigin && (publicOrigin.protocol !== 'https:' || publicOrigin.origin !== configuredOrigin)) {
  throw new Error('Set HEXFIELD_PUBLIC_ORIGIN to the exact HTTPS origin.');
}
const workshopOrigin = process.env.HEXFIELD_WORKSHOP_ORIGIN;
if (workshopOrigin && (!workshopOrigin.startsWith('https://') || new URL(workshopOrigin).origin !== workshopOrigin)) {
  throw new Error('Set HEXFIELD_WORKSHOP_ORIGIN to the exact HTTPS origin of the optional static Workshop.');
}
const clientId = process.env.HEXFIELD_GITHUB_CLIENT_ID;
const clientSecret = process.env.HEXFIELD_GITHUB_CLIENT_SECRET;
if (Boolean(clientId) !== Boolean(clientSecret)) throw new Error('Configure both GitHub OAuth credentials.');
const github = clientId && createGithubSignIn({ clientId, clientSecret });

const configuredDatabase = process.env.HEXFIELD_DB ?? 'pilot/.local/hexfield.sqlite';
const path = configuredDatabase === ':memory:' ? configuredDatabase : resolve(configuredDatabase);
if (path !== ':memory:') await mkdir(dirname(path), { recursive: true, mode: 0o700 });
const policy = loadPolicy();
const store = openStore(path, policy);
await store.sweep();
const log = publicOrigin && ((event, details) => console.log(JSON.stringify({ event, ...details })));
const server = createPilotServer({ store, policy, github, publicOrigin, workshopOrigin, log: log || undefined });
const cleanup = setInterval(() => {
  void store.sweep().catch(() => console.error('Could not clean up expired sessions and links.'));
}, 60_000).unref();

server.on('error', async error => {
  console.error(error.code === 'EADDRINUSE' ? 'Port ' + port + ' is already in use.' : error.message);
  await store.close();
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log('HEXFIELD: http://127.0.0.1:' + server.address().port));
function stop() {
  clearInterval(cleanup);
  server.close(() => { void store.close().catch(() => { process.exitCode = 1; }); });
  setTimeout(() => server.closeAllConnections(), 10_000).unref();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
