import { byId, click, fail, status } from './ui.mjs';

export function setupPush(policy, getClient) {
  const panel = byId('push-preferences');
  if (!policy.pushKey || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return {};
  panel.hidden = false;
  async function call(client, method, value) {
    const reply = await fetch('/api/push', {
      method, headers: { Authorization: 'Bearer ' + client.getAccessToken(), 'Content-Type': 'application/json' },
      body: value === undefined ? undefined : JSON.stringify(value), cache: 'no-store', redirect: 'error',
    });
    if (!reply.ok) fail('Could not update browser push preferences.');
    if (reply.status !== 204) return reply.json();
  }
  async function disable(client) {
    try { await call(client, 'DELETE'); }
    finally {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      await subscription?.unsubscribe();
    }
  }
  click('push-enable', async () => {
    const client = getClient();
    if (await Notification.requestPermission() !== 'granted') fail('Allow notifications in this browser to enable background alerts.');
    const registration = await navigator.serviceWorker.register('/push-worker.js');
    const ready = registration.active ? registration : await navigator.serviceWorker.ready;
    if (client !== getClient()) return;
    const key = Uint8Array.from(atob(policy.pushKey.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    const existing = await ready.pushManager.getSubscription();
    const subscription = existing ?? await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    try {
      if (client !== getClient()) {
        if (!existing) await subscription.unsubscribe();
        return;
      }
      await call(client, 'PUT', subscription.toJSON());
    } catch (error) {
      if (!existing) await subscription.unsubscribe().catch(() => {});
      throw error;
    }
    status('Generic background notifications are enabled for this device.');
  });
  click('push-disable', async () => {
    await disable(getClient());
    status('Background notifications were disabled for this device.');
  });
  return { disable };
}
