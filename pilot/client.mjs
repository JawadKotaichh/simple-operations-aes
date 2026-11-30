import { api, setupStorage } from './storage-ui.mjs';
import { setupAccount } from './account.mjs';
import { setupWorkshopSync } from './workshop-ui.mjs';
import { setupProtectShare } from './protect-share.mjs';
import { byId, click, element, status } from './ui.mjs';
import { accountSession } from './session.mjs';
import { WORKSHOP_CHANNEL } from '../src/workshop-sync.js';

const noticeTypes = ['link', 'sync'];

let workspace;
let redeemToken;
let activationVersion = 0;

click('redeem-button', async () => {
  const token = redeemToken;
  if (!token) return;
  const { download } = await import('./ui.mjs');
  const payload = await api('redeem', null, { method: 'POST', body: token, binary: true });
  if (redeemToken !== token || location.hash !== '#share=' + token) return;
  download(payload, 'hexfield.aesx');
  status('Ciphertext downloaded.');
});

export async function activateConnected() {
  const currentActivation = ++activationVersion;
  const url = new URL(location.href);
  const token = /^#share=([\w-]{43})$/.exec(url.hash)?.[1];
  byId('redeem').hidden = !token;
  if (token) {
    byId('signin').hidden = true;
    byId('workspace').hidden = true;
    if (redeemToken !== token) status('Redeeming the link consumes one authorized request.');
    redeemToken = token;
    return;
  }
  if (redeemToken) status('');
  redeemToken = undefined;
  if (byId('workspace').hidden && byId('signin').hidden) status('Loading…');
  workspace ??= boot().catch(error => {
    workspace = undefined;
    throw error;
  });
  const [render, session] = await Promise.all([workspace, api('session')]);
  if (activationVersion === currentActivation && location.href === url.href) render(url, session);
}

async function boot() {
  const policy = await api('policy');
  // Confirm that the configured workspace loaded. Sharing still requires its
  // own authenticated handoff; connecting does not require enabling data sync.
  if (window.opener && location.hash === '#workshop') {
    window.opener.postMessage({ channel: WORKSHOP_CHANNEL, nonce: crypto.randomUUID(),
      kind: 'preferences', action: 'read' }, new URL(policy.workshopOrigin, location.origin).origin);
  }
  let client;
  const getClient = () => client;
  const initialPreferences = () => ({ notifications: false, notice: {}, sync: {} });
  let preferences = initialPreferences();
  const getPreferences = () => preferences;
  const seen = new Set();

  function notice(kind, text, eventId) {
    if (!preferences.notifications || preferences.notice[kind] === false || (eventId && seen.has(eventId))) return;
    if (eventId) seen.add(eventId);
    if (seen.size > 1000) seen.delete(seen.values().next().value);
    const list = byId('activity');
    list.prepend(element('li', text));
    byId('activity-empty').hidden = true;
    byId('clear-activity').hidden = false;
    if (list.children.length > 25) list.lastChild.remove();
  }

  const storage = setupStorage(getClient, policy, getPreferences, notice);
  const workshop = setupWorkshopSync(getClient, getPreferences, notice, policy);
  const account = setupAccount(getClient, storage, async user => {
    try { localStorage.removeItem('hexfield.pilot.preferences.' + user); } catch { /* Browser storage can be unavailable. */ }
    disconnect();
    status('Account deleted.');
  });
  const protectShare = setupProtectShare(getClient, storage, showPage, new URL(policy.workshopOrigin, location.origin).origin);

  function showPage(id, focus = false) {
    for (const control of byId('workspace').querySelectorAll('nav [data-panel]')) {
      control.setAttribute('aria-pressed', String(control.dataset.panel === id));
      byId(control.dataset.panel).hidden = control.dataset.panel !== id;
    }
    if (focus) byId(id + '-heading').focus();
    if (id === 'cloud-vault') {
      storage.updateVaultForm();
      void storage.refreshVault();
    }
    if (id === 'files') void storage.refreshFiles();
    if (id === 'shares') void storage.refreshLinks();
    if (id === 'account') void account.refresh().catch(() => status('Device information unavailable.'));
  }

  for (const control of byId('workspace').querySelectorAll('nav [data-panel]')) {
    control.addEventListener('click', () => showPage(control.dataset.panel, true));
  }
  click('vault-upload-settings', () => {
    const category = byId('vault-upload').elements.namedItem('kind').value;
    showPage('account');
    byId('account-preferences').open = true;
    byId('account-preferences').querySelector(`[data-sync="${category}"]`).focus();
  });

  function loadPreferences(id) {
    preferences = initialPreferences();
    try {
      const value = JSON.parse(localStorage.getItem('hexfield.pilot.preferences.' + id));
      preferences.notifications = value?.notifications === true;
      for (const type of noticeTypes) preferences.notice[type] = value?.notice?.[type] !== false;
      for (const name of ['package', 'experiment', 'progress', 'preferences']) preferences.sync[name] = value?.sync?.[name] === true;
    } catch { /* Browser storage is optional for preferences. */ }
    byId('notifications').checked = preferences.notifications;
    for (const control of byId('notice-types').querySelectorAll('[data-notice]')) {
      control.checked = preferences.notice[control.dataset.notice] !== false;
      control.disabled = !preferences.notifications;
    }
    for (const checkbox of document.querySelectorAll('[data-sync]')) checkbox.checked = preferences.sync[checkbox.dataset.sync];
  }

  for (const checkbox of document.querySelectorAll('#notifications, [data-sync], [data-notice]')) {
    checkbox.addEventListener('change', () => {
      if (checkbox.dataset.sync) preferences.sync[checkbox.dataset.sync] = checkbox.checked;
      else if (checkbox.dataset.notice) preferences.notice[checkbox.dataset.notice] = checkbox.checked;
      else preferences[checkbox.id] = checkbox.checked;
      if (checkbox.id === 'notifications') {
        for (const control of byId('notice-types').querySelectorAll('[data-notice]')) control.disabled = !checkbox.checked;
      }
      try {
        localStorage.setItem('hexfield.pilot.preferences.' + client.getUserId(), JSON.stringify(preferences));
      } catch { status('Preferences apply until this tab closes.'); }
      if (checkbox.dataset.sync) workshop.refresh();
    });
  }
  function clearActivity() {
    byId('activity').replaceChildren();
    byId('activity-empty').hidden = false;
    byId('clear-activity').hidden = true;
  }
  click('clear-activity', clearActivity);

  function connect(session) {
    client = accountSession(session);
    byId('connection').textContent = '@' + session.login;
    loadPreferences(session.accountId);
    byId('signin').hidden = true;
    byId('workspace').hidden = false;
    showPage('files');
    status('');
  }

  function disconnect() {
    activationVersion += 1;
    client = undefined;
    workshop.stop();
    byId('workspace').hidden = true;
    byId('signin').hidden = false;
    byId('connection').textContent = '';
    account.clear();
    protectShare.clear();
    storage.clear();
    clearActivity();
    seen.clear();
  }

  window.addEventListener('hexfield-session-expired', event => {
    if (client && event.detail === client.getSessionId()) {
      disconnect();
      status('Your session ended. Sign in again.');
    }
  });
  click('logout', async () => {
    await client.logout();
    disconnect();
    status('Signed out.');
  });
  return (url, session) => {
    const intent = url.hash === '#workshop-sync-panel' ? 'workshop' : url.hash.slice(1);
    const signIn = byId('github-signin');
    signIn.href = '/auth/github' + (['workshop', 'protect-link'].includes(intent) ? '?from=' + intent : '');
    signIn.hidden = !policy.githubSignIn;
    byId('share-signin-hint').hidden = !policy.githubSignIn || intent !== 'protect-link';
    byId('github-unavailable').hidden = policy.githubSignIn;

    if (session) {
      if (client?.getSessionId() !== session.id) {
        if (client) disconnect();
        connect(session);
      }
      byId('signin').hidden = true;
      byId('workspace').hidden = false;
      if (intent === 'workshop') {
        showPage('cloud-vault');
        byId('workshop-sync-panel').open = true;
      }
      protectShare.show();
    } else {
      if (client) disconnect();
      byId('signin').hidden = false;
    }
    if (byId('connected-status').textContent === 'Loading…') status('');

    const login = url.searchParams.get('login');
    if (login) {
      history.replaceState(history.state, '', url.pathname + url.hash);
      status(login === 'limit' ? 'Session limit reached. Sign out of another session and try again.' :
        login === 'cancelled' ? 'Sign-in cancelled.' : 'GitHub sign-in failed. Try again.');
    }
  };
}
