import { generateVAPIDKeys, sendNotification } from 'web-push';
import { link, readFile, rm, writeFile } from 'node:fs/promises';
import { createECDH, randomBytes } from 'node:crypto';
import { RequestError } from './store.mjs';

const application = 'local.hexfield.webpush';
const allowedHosts = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']);

export function validateSubscription(data) {
  let url;
  try { url = new URL(data?.endpoint); } catch { throw new RequestError(400, 'Invalid push subscription.'); }
  const host = url.hostname;
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      url.href.length > 2048 || (!allowedHosts.has(host) && !host.endsWith('.notify.windows.com'))) {
    throw new RequestError(400, 'Unsupported browser push service.');
  }
  const keys = data.keys;
  if (!/^[\w-]{87}$/.test(keys?.p256dh ?? '') || !/^[\w-]{22}$/.test(keys?.auth ?? '') ||
      Buffer.from(keys.p256dh, 'base64url')[0] !== 4) {
    throw new RequestError(400, 'Invalid push subscription keys.');
  }
  return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export async function loadVapid(path) {
  const read = async () => {
    const contents = await readFile(path, 'utf8');
    try {
      const keys = JSON.parse(contents);
      if (typeof keys?.privateKey === 'string' && /^[\w-]{43}$/.test(keys.privateKey)) {
        const curve = createECDH('prime256v1');
        curve.setPrivateKey(Buffer.from(keys.privateKey, 'base64url'));
        if (curve.getPublicKey().toString('base64url') === keys.publicKey) return keys;
      }
    } catch { /* Report key corruption without including file contents. */ }
    throw new Error('Stored VAPID keys are invalid. Restore the original key file.');
  };
  try { return await read(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const keys = generateVAPIDKeys();
  const temporary = path + '.' + randomBytes(16).toString('hex') + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(keys), { mode: 0o600, flag: 'wx', flush: true });
    await link(temporary, path);
  }
  catch (error) {
    if (error.code === 'EEXIST') return await read();
    throw error;
  } finally { await rm(temporary, { force: true }); }
  return keys;
}

export function createPushService({ store, upstream, keys, subject, callbackRoot, synapseAddress, deliver = sendNotification }) {
  const seen = new Map();
  const delivering = new Map();
  const changes = new Map();
  async function change(owner, device, operation) {
    const key = JSON.stringify([owner, device]);
    const current = (changes.get(key) ?? Promise.resolve()).catch(() => {}).then(operation);
    changes.set(key, current);
    try { return await current; }
    finally { if (changes.get(key) === current) changes.delete(key); }
  }
  async function setPusher(authorization, payload) {
    const response = await fetch(new URL('/_matrix/client/v3/pushers/set', upstream), {
      method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: application, ...payload }), signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    if (!response.ok) throw new RequestError(502, 'Could not update Matrix notifications.');
  }

  return {
    publicKey: keys.publicKey,
    async enabled(owner, device) { return Boolean(await store.pushForDevice(owner, device)); },
    enable(owner, device, authorization, input) {
      return change(owner, device, async () => {
        const subscription = validateSubscription(input);
        const previous = await store.pushForDevice(owner, device);
        const id = previous?.id ?? randomBytes(32).toString('base64url');
        await store.savePush(owner, device, id, JSON.stringify(subscription));
        try {
          await setPusher(authorization, {
            kind: 'http', pushkey: id, app_display_name: 'HEXFIELD', device_display_name: 'HEXFIELD browser',
            lang: 'en', append: false, data: { url: callbackRoot + id, format: 'event_id_only' },
          });
        } catch (error) {
          if (previous) await store.savePush(owner, device, id, previous.subscription);
          else await store.removePush(id);
          throw error;
        }
      });
    },
    disable(owner, device, authorization) {
      return change(owner, device, async () => {
        const current = await store.pushForDevice(owner, device);
        if (!current) return;
        await store.removePush(current.id);
        await setPusher(authorization, { kind: null, pushkey: current.id });
      });
    },
    accepts(address) {
      return address === synapseAddress || address === '::ffff:' + synapseAddress;
    },
    async notify(id, payload) {
      const notice = payload?.notification;
      if (!Array.isArray(notice?.devices) ||
          !notice.devices.some(device => device?.app_id === application && device.pushkey === id)) {
        throw new RequestError(400, 'Invalid Matrix notification.');
      }
      const current = await store.pushById(id);
      if (!current) return { rejected: [id] };
      if (typeof notice.event_id !== 'string' || !notice.event_id || notice.event_id.length > 255) return { rejected: [] };
      const dedupe = id + ':' + notice.event_id;
      const now = Date.now();
      if ((seen.get(dedupe) ?? 0) > now) return { rejected: [] };
      if (delivering.has(dedupe)) return delivering.get(dedupe);
      const result = (async () => {
        try {
          await deliver(JSON.parse(current.subscription), 'activity', {
            TTL: 120, urgency: 'normal', timeout: 5000,
            vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey },
          });
          if (seen.size >= 2000) seen.delete(seen.keys().next().value);
          seen.set(dedupe, Date.now() + 600_000);
          return { rejected: [] };
        } catch (error) {
          if ([404, 410].includes(error.statusCode)) {
            return { rejected: await store.removePush(id, current.subscription) ? [id] : [] };
          }
          throw new RequestError(502, 'Push service unavailable.');
        }
      })();
      delivering.set(dedupe, result);
      try { return await result; }
      finally { delivering.delete(dedupe); }
    },
  };
}
