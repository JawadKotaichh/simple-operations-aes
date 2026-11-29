import { buildPackage, openPackage } from '../src/aesx-draft.js';
import { WORKSHOP_CHANNEL, WORKSHOP_CATEGORIES, WORKSHOP_KEYS, workshopValue } from '../src/workshop-sync.js';
import { api } from './storage-ui.mjs';
import { byId, button, click, element, fail, field, submit } from './ui.mjs';

const names = { progress: 'Academy progress', experiment: 'Public Playground recipes', preferences: 'Workshop appearance' };
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const version = record => record ? record.id + ':' + record.revision : null;
const changedLocally = () => Object.assign(new Error('Workshop data changed while syncing.'), { status: 409 });

export function setupWorkshopSync(getClient, preferences, notice, policy) {
  const workshopOrigin = new URL(policy.workshopOrigin, location.origin).origin;
  const requests = new Map();
  const rows = Object.fromEntries(WORKSHOP_CATEGORIES.map(kind => [kind, element('li', names[kind] + ' · Local only')]));
  byId('workshop-states').append(...Object.values(rows));
  let active;
  let timer;

  window.addEventListener('message', event => {
    if (event.origin !== workshopOrigin || event.source !== active?.opener || event.data?.channel !== WORKSHOP_CHANNEL) return;
    const receive = requests.get(event.data.nonce);
    if (receive) receive(event.data);
  });

  async function bridge(context, kind, action, value, expected) {
    check(context, kind);
    if (!context.external) {
      const key = WORKSHOP_KEYS[kind];
      const raw = localStorage.getItem(key);
      const current = workshopValue(kind, kind === 'preferences' ? raw : JSON.parse(raw));
      if (action === 'write') {
        if (JSON.stringify(current) !== expected) throw changedLocally();
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, kind === 'preferences' ? value : JSON.stringify(value));
      }
      return current;
    }
    const workshop = context.opener;
    if (!workshop || workshop.closed) fail('Reopen the connected workspace from the offline workshop.');
    return new Promise((resolve, reject) => {
      const nonce = crypto.randomUUID();
      const finish = operation => {
        clearTimeout(timeout);
        context.signal.removeEventListener('abort', abort);
        requests.delete(nonce);
        operation();
      };
      const abort = () => finish(() => reject(context.signal.reason));
      const timeout = setTimeout(() => finish(() => reject(new Error('The offline workshop stopped responding.'))), 3000);
      context.signal.addEventListener('abort', abort, { once: true });
      requests.set(nonce, reply => {
        if (reply.conflict === true) finish(() => reject(changedLocally()));
        else if (reply.error === true) finish(() => reject(new Error('Workshop local storage was unavailable.')));
        else {
          finish(() => {
            try { resolve(workshopValue(kind, reply.value)); } catch (error) { reject(error); }
          });
        }
      });
      try { workshop.postMessage({ channel: WORKSHOP_CHANNEL, nonce, kind, action, value, expected }, workshopOrigin); }
      catch (error) { finish(() => reject(error)); }
    });
  }

  const report = (kind, text) => { rows[kind].textContent = names[kind] + ' · ' + text; };
  function check(context, kind) {
    if (active !== context || getClient() !== context.client || !preferences().sync[kind]) {
      fail('This category is paused.');
    }
  }
  async function authorized(context, path, options) {
    context.signal.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort(context.signal.reason);
    const deadline = setTimeout(() => controller.abort(), 15_000);
    context.signal.addEventListener('abort', abort, { once: true });
    try { return await api(path, context.client.getAccessToken(), { ...options, signal: controller.signal }); }
    finally {
      context.signal.removeEventListener('abort', abort);
      clearTimeout(deadline);
    }
  }

  async function encode(kind, value, secret) {
    const bytes = encoder.encode(JSON.stringify({ version: 1, kind, value }));
    return buildPackage([{ name: 'workshop.json', type: 'file', bytes }], { mode: 'password', secret });
  }
  async function decrypt(context, kind, record) {
    if (!record) return null;
    const payload = await authorized(context, 'vault/' + record.id + '?revision=' + record.revision, { binary: true });
    if (payload.byteLength > 16_384) fail('Workshop snapshot exceeds its size limit.');
    const entries = await openPackage(decoder.decode(payload), context.secret);
    if (entries.length !== 1 || entries[0].name !== 'workshop.json') fail('Invalid workshop snapshot.');
    const snapshot = JSON.parse(decoder.decode(entries[0].bytes));
    if (snapshot.version !== 1 || snapshot.kind !== kind || !Object.hasOwn(snapshot, 'value')) fail('Invalid workshop snapshot.');
    return workshopValue(kind, snapshot.value);
  }
  async function save(context, kind, value, record) {
    const payload = await encode(kind, value, context.secret);
    check(context, kind);
    return authorized(context, 'workshop/' + kind + (record ? '?id=' + record.id : ''),
      { method: 'PUT', revision: record?.revision ?? 0, body: payload });
  }
  function synced(state, value, record) {
    state.baseline = { value, remote: version(record) };
  }

  function conflict(context, kind, state, record, remote) {
    const row = rows[kind];
    report(kind, 'Conflict. Choose which version to use.');
    state.conflict = true;
    notice('sync', 'A Workshop sync conflict needs review.');
    const decorate = (label, operation) => button(label, async () => {
      check(context, kind);
      if (state.busy) return;
      state.busy = true;
      try {
        const local = await bridge(context, kind, 'read');
        const latest = await authorized(context, 'workshop/' + kind);
        check(context, kind);
        if (version(latest) !== version(record)) {
          state.conflict = false;
          report(kind, 'Cloud changed again. Checking the latest revision.');
          return;
        }
        await operation(local);
        check(context, kind);
        state.conflict = false;
        report(kind, 'Encrypted & synced');
      } catch (error) {
        if (active !== context || !preferences().sync[kind]) return;
        if (error.status !== 409) throw error;
        state.conflict = false;
        report(kind, 'Data changed again. Checking the latest versions.');
      } finally {
        state.busy = false;
      }
    });
    async function useCloud(local) {
      check(context, kind);
      await bridge(context, kind, 'write', remote, JSON.stringify(local));
      synced(state, remote, record);
    }
    const keepBoth = decorate('Keep both', async local => {
      const payload = await encode(kind, local, context.secret);
      check(context, kind);
      await authorized(context, 'vault?kind=' + kind, { method: 'POST', body: payload });
      await useCloud(local);
    });
    if (kind !== 'preferences') row.append(' ', keepBoth);
    row.append(' ', decorate('Use this device', async local => {
      const saved = await save(context, kind, local, record);
      synced(state, local, saved);
    }), decorate('Use cloud', useCloud));
  }

  async function synchronize(context, kind) {
    const state = context.states[kind];
    if (state.busy) return;
    if (!preferences().sync[kind]) {
      state.baseline = undefined;
      state.conflict = false;
      report(kind, 'Local only');
      return;
    }
    if (state.conflict) return;
    state.busy = true;
    try {
      const local = await bridge(context, kind, 'read');
      check(context, kind);
      const record = await authorized(context, 'workshop/' + kind);
      check(context, kind);
      const base = state.baseline;
      if (base && base.remote === version(record)) {
        if (!same(local, base.value)) {
          report(kind, 'Pending upload');
          synced(state, local, await save(context, kind, local, record));
        }
      } else {
        const remote = await decrypt(context, kind, record);
        check(context, kind);
        if (same(local, remote)) synced(state, local, record);
        else if (!record && !base) synced(state, local, await save(context, kind, local, null));
        else if (record && (base ? same(local, base.value) : local === null)) {
          await bridge(context, kind, 'write', remote, JSON.stringify(local));
          synced(state, remote, record);
        } else {
          conflict(context, kind, state, record, remote);
          return;
        }
      }
      if (active === context) report(kind, 'Encrypted & synced');
    } catch (error) {
      if (active !== context || !preferences().sync[kind]) return;
      const message = error.status === 409 ? 'Pending. Checking the latest versions.' :
        !navigator.onLine ? 'Pending. Waiting for a connection.' : 'Sync paused for this attempt. Check the connection and passphrase.';
      report(kind, message);
    } finally {
      state.busy = false;
    }
  }

  function refresh() {
    const context = active;
    if (!context) return;
    if (context.external && (!context.opener || context.opener.closed)) {
      stop();
      byId('workshop-connection').textContent = 'Workshop closed. Unlock sync again from the offline workshop.';
      return;
    }
    for (const kind of WORKSHOP_CATEGORIES) void synchronize(context, kind);
  }

  function stop() {
    clearInterval(timer);
    active?.controller.abort();
    active = undefined;
    for (const kind of WORKSHOP_CATEGORIES) report(kind, 'Local only');
    byId('workshop-lock').hidden = true;
    byId('workshop-connection').textContent = 'Workshop sync is locked.';
    byId('workshop-unlock').reset();
  }

  submit('workshop-unlock', form => {
    const external = location.hash === '#workshop';
    if (external && (!window.opener || window.opener.closed)) fail('The Workshop tab is unavailable. Reopen it or use the embedded Workshop from the workspace home.');
    if (!external && !policy.embeddedWorkshop) fail('Open the connected workspace from the offline workshop.');
    if (!WORKSHOP_CATEGORIES.some(kind => preferences().sync[kind])) fail('Enable a Workshop category in Account and privacy.');
    const secret = field(form, 'secret').value;
    if (secret.length < 12) fail('Use a passphrase of at least 12 characters.');
    stop();
    const controller = new AbortController();
    active = { client: getClient(), secret, external, opener: window.opener, controller, signal: controller.signal,
      states: Object.fromEntries(WORKSHOP_CATEGORIES.map(kind => [kind, {}])) };
    timer = setInterval(refresh, 5000);
    byId('workshop-connection').textContent = external ?
      'Sync is unlocked for the linked workshop tab.' : 'Sync is unlocked for this workspace. Open the workshop below to make changes.';
    byId('workshop-lock').hidden = false;
    refresh();
  });
  click('workshop-lock', stop);
  const embedded = byId('workshop-inline');
  embedded.hidden = !policy.embeddedWorkshop;
  embedded.addEventListener('toggle', () => {
    const frame = embedded.querySelector('iframe');
    if (embedded.open && !frame.hasAttribute('src')) frame.src = '/workshop/';
  });
  window.addEventListener('online', refresh);
  return { stop, refresh };
}
