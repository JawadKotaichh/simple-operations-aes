import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, cp, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const pilot = import.meta.dirname;
const root = dirname(pilot);
const data = resolve(process.env.PILOT_DATA ?? join(pilot, '.local'));
const config = join(data, 'synapse', 'homeserver.yaml');
const python = resolve(process.env.PILOT_PYTHON ?? join(pilot, '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'));
const register = join(dirname(python), process.platform === 'win32' ? 'register_new_matrix_user.exe' : 'register_new_matrix_user');
const upstream = 'http://127.0.0.1:8008';
const env = {
  ...process.env,
  HEXFIELD_PILOT: '1',
  PORT: '4173',
  PILOT_BIND: '127.0.0.1',
  PILOT_PORT: '4174',
  PILOT_UPSTREAM: upstream,
  PILOT_DB: join(data, 'pilot.sqlite'),
  PILOT_VAPID_FILE: join(data, 'vapid.json'),
  PILOT_SYNAPSE_DATA: dirname(config),
  PILOT_ACCOUNT_LIFECYCLE: join(data, 'account-lifecycle'),
  PYTHONPATH: join(pilot, 'synapse'),
};
const launch = (command, args) => spawn(command, args, { cwd: root, env, stdio: 'inherit' });
async function run(command, args) {
  const [code] = await once(launch(command, args), 'exit');
  if (code !== 0) throw new Error('A setup command exited with code ' + code + '.');
}

function listening(port) {
  return new Promise(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

async function exclusively(action) {
  await mkdir(dirname(data), { recursive: true });
  const path = data + '.lock';
  const lock = await open(path, 'wx', 0o600).catch(error => {
    if (error.code === 'EEXIST') throw new Error('The pilot data is already in use. Stop the connected stack first.');
    throw error;
  });
  try {
    await lock.writeFile(String(process.pid));
    await action();
  } finally {
    await lock.close();
    await rm(path);
  }
}

async function start() {
  for (const port of [4173, 4174, 8008]) {
    if (await listening(port)) throw new Error('Loopback port ' + port + ' is already in use.');
  }
  await access(python).catch(() => { throw new Error('Create the Synapse virtual environment using pilot/README.md.'); });
  await access(join(pilot, 'dist', 'client.js')).catch(() => { throw new Error('Run npm --prefix pilot run build first.'); });
  await mkdir(data, { recursive: true, mode: 0o700 });
  await run(python, [join(pilot, 'synapse', 'launch.py'), '--prepare']);
  const args = ['-m', 'synapse.app.homeserver', '-c', config];
  await run(python, [...args, '--generate-keys']);

  const children = [];
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    }
  };
  function service(name, command, args) {
    const child = launch(command, args);
    const completion = new Promise(resolve => {
      const finish = code => {
        if (!stopping) {
          console.error(name + ' stopped unexpectedly' + (code === null ? '.' : ' with code ' + code + '.'));
          process.exitCode = 1;
          stop();
        }
        resolve();
      };
      child.once('error', error => { console.error(error.message); finish(null); });
      child.once('exit', finish);
    });
    children.push({ child, completion });
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    service('Synapse', python, args);
    const deadline = Date.now() + 60_000;
    while (!stopping) {
      const response = await fetch(upstream + '/_matrix/client/versions', { signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (response?.ok) break;
      if (Date.now() > deadline) throw new Error('Synapse did not become ready within 60 seconds.');
      await setTimeout(250);
    }
    if (stopping) return;
    service('Connected gateway', process.execPath, [join(pilot, 'server.mjs')]);
    service('Offline workshop', process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))]);
    await Promise.race(children.map(child => child.completion));
  } finally {
    stop();
    await Promise.all(children.map(child => child.completion));
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

const contains = (parent, child) => {
  const path = relative(parent, child);
  return !path || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')));
};

async function snapshot(mode, path) {
  if (!path) throw new Error('Supply an explicit backup directory.');
  if (env.PILOT_DB_HOST || env.PILOT_GATEWAY_DATABASE_URL) throw new Error('Use a coordinated PostgreSQL backup with the native pilot data.');
  const supplied = resolve(path);
  if (contains(data, supplied) || contains(supplied, data)) throw new Error('Use a backup directory separate from the pilot data.');
  const [source, destination] = mode === 'backup' ? [data, supplied] : [supplied, data];
  await Promise.all([access(join(source, 'pilot.sqlite')), access(join(source, 'synapse', 'homeserver.db'))]);
  try {
    await access(destination);
    throw new Error('The destination already exists. Choose a new directory.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const staging = destination + '.copying-' + process.pid;
  await mkdir(staging, { mode: 0o700 });
  try {
    for (const name of await readdir(source)) {
      await cp(join(source, name), join(staging, name), { recursive: true, force: false, errorOnExist: true });
    }
    await rename(staging, destination);
    console.log((mode === 'backup' ? 'Backed up to ' : 'Restored to ') + destination);
  } catch (error) {
    await rm(staging, { recursive: true });
    throw error;
  }
}

const [action, argument] = process.argv.slice(2);
try {
  if (action === 'start') await exclusively(start);
  else if (action === 'account') await run(register, ['-c', config, '--no-admin', upstream]);
  else if (action === 'backup' || action === 'restore') await exclusively(() => snapshot(action, argument));
  else throw new Error('Choose start, account, backup, or restore.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
