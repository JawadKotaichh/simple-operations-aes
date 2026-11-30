import { inspectPackage, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { PACKAGE_CHANNEL } from '../src/workshop-sync.js';
import { byId, click, fail } from './ui.mjs';

export function setupProtectShare(getClient, storage, showPage, workshopOrigin) {
  const fromProtect = location.hash === '#protect-link';
  const mode = 'link';
  const opener = window.opener;
  const tab = crypto.randomUUID();
  const channel = new BroadcastChannel(PACKAGE_CHANNEL);
  const panel = byId('protect-share');
  const hint = byId('protect-share-state');
  const transfer = byId('protect-share-transfer');
  let staged;
  let used = false;
  let handoff;
  let offered;

  function clear() {
    used = true;
    staged = undefined;
    panel.hidden = true;
    transfer.hidden = true;
    storage.stageLink(undefined);
  }

  function show() {
    if ((!staged && (!fromProtect || !opener || used)) || !getClient()) return;
    panel.hidden = false;
    showPage('shares');
  }

  function stage({ mode, packageText, error }) {
    if (error || mode !== 'link' ||
        typeof packageText !== 'string' || packageText.length > MAX_PACKAGE_BYTES) fail('The workshop could not prepare this package.');
    inspectPackage(packageText);
    staged = { mode, packageText };
    transfer.hidden = false;
    hint.textContent = 'Package selected in Protect. Choose link options below and confirm creation.';
    storage.stageLink(packageText, clear);
    show();
  }

  if (fromProtect && opener) {
    window.addEventListener('message', event => {
      if (event.source !== opener || ![workshopOrigin, location.origin].includes(event.origin) || event.data?.channel !== PACKAGE_CHANNEL ||
          event.data.mode !== mode || staged || used) return;
      try {
        stage(event.data);
      } catch (error) {
        hint.textContent = error.message;
      }
    });
    for (const origin of new Set([workshopOrigin, location.origin])) {
      opener.postMessage({ channel: PACKAGE_CHANNEL, mode, action: 'ready' }, origin);
    }
  }

  channel.addEventListener('message', ({ data }) => {
    if (data?.action === 'find' && getClient() && !staged) {
      offered = { peer: data.from, nonce: data.nonce, until: Date.now() + 2500 };
      channel.postMessage({ action: 'available', from: tab, to: data.from, nonce: data.nonce });
    } else if (data?.to === tab && data.action === 'available' && handoff?.nonce === data.nonce && staged && !handoff.peer) {
      handoff.peer = data.from;
      channel.postMessage({ action: 'stage', from: tab, to: data.from, nonce: data.nonce, item: staged });
    } else if (data?.to === tab && data.action === 'stage' && getClient() && !staged && offered?.peer === data.from &&
        offered.nonce === data.nonce && offered.until >= Date.now()) {
      offered = undefined;
      try {
        stage(data.item);
        channel.postMessage({ action: 'received', from: tab, to: data.from, nonce: data.nonce });
      } catch { /* Reject unsupported packages. */ }
    } else if (data?.to === tab && data.action === 'received' && handoff?.nonce === data.nonce && handoff.peer === data.from) {
      clear();
      byId('status').textContent = 'Package moved. Return to your signed-in connected tab to review it.';
    }
  });
  click('protect-share-transfer', async () => {
    const nonce = crypto.randomUUID();
    handoff = { nonce };
    channel.postMessage({ action: 'find', from: tab, nonce });
    await new Promise(resolve => setTimeout(resolve, 2500));
    if (handoff?.nonce === nonce) {
      handoff = undefined;
      if (staged) fail('No available signed-in connected tab accepted this package.');
    }
  });
  click('protect-share-discard', clear);
  return { show, clear };
}
