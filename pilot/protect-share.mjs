import { inspectPackage, MAX_PACKAGE_BYTES } from '../src/aesx-draft.js';
import { PACKAGE_CHANNEL } from '../src/workshop-sync.js';
import { byId, click } from './ui.mjs';

export function setupProtectShare(getClient, storage, showPage, workshopOrigin) {
  const opener = location.hash === '#protect-link' ? window.opener : null;
  const form = byId('link-create');
  const panel = byId('protect-share');
  const hint = byId('protect-share-state');
  const retry = byId('protect-share-retry');
  let staged;
  let state = 'waiting';
  let intent = Boolean(opener);

  function clear() {
    intent = Boolean(opener);
    state = 'waiting';
    staged = undefined;
    panel.hidden = true;
    retry.hidden = true;
    form.hidden = false;
  }

  async function create(client) {
    const body = staged;
    if (!client || !body || !['ready', 'failed'].includes(state)) return;
    state = 'uploading';
    retry.hidden = true;
    hint.textContent = 'Creating secure link…';
    try {
      await storage.createLink(client, body);
      if (client !== getClient() || staged !== body) return;
      state = 'done';
      staged = undefined;
      panel.hidden = true;
    } catch {
      if (client !== getClient() || staged !== body) return;
      state = 'failed';
      hint.textContent = 'Could not create the link.';
      retry.hidden = false;
    }
  }

  function show() {
    const client = getClient();
    if (!intent || !client || state === 'done') return;
    form.hidden = true;
    panel.hidden = false;
    showPage('shares');
    if (state === 'ready') void create(client);
  }

  function stage(packageText) {
    if (typeof packageText !== 'string' || packageText.length > MAX_PACKAGE_BYTES) throw new Error('Invalid AESX package.');
    inspectPackage(packageText);
    intent = true;
    staged = packageText;
    state = 'ready';
  }

  if (opener) {
    window.addEventListener('message', event => {
      const { channel, mode, packageText, error } = event.data ?? {};
      if (event.source !== opener || ![workshopOrigin, location.origin].includes(event.origin) ||
          channel !== PACKAGE_CHANNEL || mode !== 'link' || state !== 'waiting') return;
      try {
        if (error) throw new Error();
        stage(packageText);
        show();
      } catch {
        hint.textContent = 'Return to Encrypt & Open and choose Share secure link again.';
      }
    });
    for (const origin of new Set([workshopOrigin, location.origin])) {
      opener.postMessage({ channel: PACKAGE_CHANNEL, mode: 'link', action: 'ready' }, origin);
    }
  }

  click('protect-share-retry', () => create(getClient()));
  return { stage, show, clear };
}
