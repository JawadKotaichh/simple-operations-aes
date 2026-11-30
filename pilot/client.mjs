import { api, setupStorage } from './storage-ui.mjs';
import { setupAccount } from './account.mjs';
import { setupWorkshopSync } from './workshop-ui.mjs';
import { setupProtectShare } from './protect-share.mjs';
import { byId, click, element, fail, field, status, submit } from './ui.mjs';
import { accountRequest, accountSession } from './session.mjs';
import { VAULT_CHANNEL, WORKSHOP_CHANNEL } from '../src/workshop-sync.js';

const sessionKey = 'hexfield.pilot.session';
const noticeTypes = ['link', 'sync'];

async function boot() {
  const token = /^#share=([\w-]{43})$/.exec(location.hash)?.[1];
  if (token) {
    byId('redeem').hidden = false;
    status('Redeeming the link consumes one authorized request.');
    click('redeem-button', async () => {
      const { download } = await import('./ui.mjs');
      const payload = await api('redeem', null, { method: 'POST', body: token, binary: true });
      download(payload, 'hexfield.aesx');
      status('Ciphertext downloaded.');
    });
    return;
  }
  const policy = await api('policy');
  // Confirm that the configured workspace loaded. Sharing still requires its
  // own authenticated handoff; connecting does not require enabling data sync.
  if (window.opener && location.hash === '#workshop') {
    window.opener.postMessage({ channel: WORKSHOP_CHANNEL, nonce: crypto.randomUUID(),
      kind: 'preferences', action: 'read' }, new URL(policy.workshopOrigin, location.origin).origin);
  }
  let client;
  let releaseLock;
  let session;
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
    if (list.children.length > 25) list.lastChild.remove();
  }

  const storage = setupStorage(getClient, policy, getPreferences, notice);
  const embedded = byId('workshop-inline').querySelector('iframe');
  let vaultCopyPending = false;
  window.addEventListener('message', async event => {
    if (event.source !== embedded.contentWindow || event.origin !== location.origin ||
        event.data?.channel !== VAULT_CHANNEL || event.ports.length !== 1) return;
    const [port] = event.ports;
    if (vaultCopyPending) {
      port.postMessage('Wait for the current Vault upload.');
      port.close();
      return;
    }
    vaultCopyPending = true;
    try {
      if (!(event.data.blob instanceof Blob)) fail('Choose a supported AESX package.');
      await storage.copySelectedPackage(event.data.blob);
      port.postMessage('Encrypted package copied to Cloud Vault.');
    } catch (error) {
      port.postMessage(error.status === 413 ? 'The Cloud Vault storage quota was exceeded.' : error.message);
    } finally { vaultCopyPending = false; port.close(); }
  });
  const workshop = setupWorkshopSync(getClient, getPreferences, notice, policy);
  const account = setupAccount(getClient, storage, policy, async user => {
    try { localStorage.removeItem('hexfield.pilot.preferences.' + user); } catch { /* Browser storage can be unavailable. */ }
    await disconnect(false);
    status('Account deactivated. Hosted Vault records and share links were removed.');
  });
  const protectShare = setupProtectShare(getClient, storage, showPage, new URL(policy.workshopOrigin, location.origin).origin);

  function showPage(id, focus = false) {
    for (const control of byId('workspace').querySelectorAll('nav [data-page]')) {
      control.setAttribute('aria-pressed', String(control.dataset.page === id));
      byId(control.dataset.page).hidden = control.dataset.page !== id;
    }
    if (focus) byId(id + '-heading').focus();
    if (id === 'vault') void storage.refreshVault().catch(() => status('Cloud Vault unavailable.'));
    if (id === 'shares') void storage.refreshLinks().catch(() => status('Secure Links unavailable.'));
    if (id === 'account') void account.refresh().catch(() => status('Device information unavailable.'));
  }

  for (const control of byId('workspace').querySelectorAll('nav [data-page]')) {
    control.addEventListener('click', () => showPage(control.dataset.page, true));
  }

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
  click('clear-activity', () => byId('activity').replaceChildren());

  function acquireTab() {
    if (!navigator.locks) fail('Web Locks are required for the connected workspace.');
    return new Promise((resolve, reject) => {
      void navigator.locks.request('hexfield.pilot.crypto', { ifAvailable: true }, lock => {
        if (!lock) {
          reject(new Error('The pilot is already open in this browser profile. Use a separate browser profile for a second device.'));
          return;
        }
        return new Promise(release => {
          releaseLock = release;
          resolve();
        });
      }).catch(reject);
    });
  }

  async function connect(result) {
    if (typeof result.user_id !== 'string' || !result.user_id.endsWith(':' + policy.matrixName) ||
        !/^[\w-]{1,128}$/.test(result.device_id) || typeof result.access_token !== 'string') fail('Invalid local Matrix session.');
    session = result;
    const next = accountSession(result);
    const identity = await next.whoami();
    if (identity.user_id !== result.user_id || identity.device_id !== result.device_id) fail('Invalid local account session.');
    client = next;
    byId('connection').textContent = 'Matrix connected';
    try { sessionStorage.setItem(sessionKey, JSON.stringify(result)); } catch { /* Session can remain in memory. */ }
    loadPreferences(result.user_id);
    byId('signin').hidden = true;
    byId('workspace').hidden = false;
    showPage('vault');
    byId('workshop-sync-panel').open = location.hash === '#workshop' && Boolean(window.opener);
    protectShare.show();
    status('Signed in to the connected workspace.');
  }

  window.addEventListener('hexfield-session-expired', event => {
    if (client && event.detail === client.getAccessToken()) {
      void disconnect(false).then(() => status('This session expired or was revoked.'));
    }
  });

  async function disconnect(remote) {
    const previous = client;
    if (!previous) return;
    workshop.stop();
    if (remote) {
      try { await previous.logout(); }
      catch (error) { if (error.data?.errcode !== 'M_UNKNOWN_TOKEN') throw error; }
      if (client !== previous) return;
    }
    client = undefined;
    byId('workspace').hidden = true;
    byId('signin').hidden = false;
    byId('connection').textContent = '';
    sessionStorage.removeItem(sessionKey);
    account.clear();
    protectShare.clear();
    storage.clear();
    byId('activity').replaceChildren();
    seen.clear();
    session = undefined;
    releaseLock?.();
    releaseLock = undefined;
    status('Signed out of this Matrix session.');
  }

  const params = new URL(location.href).searchParams;
  let ssoToken;
  if (params.has('loginToken')) {
    const state = params.get('sso');
    const expected = sessionStorage.getItem('hexfield.pilot.sso');
    sessionStorage.removeItem('hexfield.pilot.sso');
    if (state && expected?.startsWith(state + ':')) ssoToken = params.get('loginToken');
    const workshopHash = ssoToken && expected.endsWith(':workshop') ? '#workshop' : '';
    history.replaceState(null, '', '/' + workshopHash);
  }
  if (policy.passkeyProvider) {
    const initiate = byId('passkey-link');
    initiate.addEventListener('click', event => {
      event.preventDefault();
      const state = crypto.randomUUID().replaceAll('-', '');
      sessionStorage.setItem('hexfield.pilot.sso', state + ':' + (location.hash === '#workshop' ? 'workshop' : ''));
      const query = new URLSearchParams({ redirectUrl: location.origin + '/?sso=' + state });
      location.assign('/_matrix/client/v3/login/sso/redirect/oidc-hexfield?' + query);
    });
    byId('passkey-signin').hidden = false;
  }
  submit('login', async form => {
    await acquireTab();
    const password = field(form, 'password').value;
    field(form, 'password').value = '';
    const username = field(form, 'username').value.trim();
    const device = field(form, 'device').value.trim();
    try {
      const result = await accountRequest('/login', { method: 'POST', payload: {
        type: 'm.login.password',
        identifier: { type: 'm.id.user', user: username },
        password,
        initial_device_display_name: device,
      } });
      await connect(result);
    } catch (error) {
      if (session) {
        await accountSession(session).logout().catch(() => {});
        session = undefined;
      }
      releaseLock?.();
      releaseLock = undefined;
      if (error.httpStatus === 403) fail('Sign-in denied. Check the local credentials or device limit.');
      if (error.httpStatus === 502) fail('The local Matrix homeserver is unavailable.');
      throw error;
    }
  });
  if (['invite', 'public'].includes(policy.registrationMode)) {
    const panel = byId('registration');
    const form = byId('register');
    const invitation = field(form, 'invitation');
    invitation.required = policy.registrationMode === 'invite';
    invitation.disabled = !invitation.required;
    invitation.closest('label').hidden = invitation.disabled;
    const confirmation = field(form, 'confirmation');
    confirmation.addEventListener('input', () => confirmation.removeAttribute('aria-invalid'));
    panel.hidden = false;
    submit('register', async form => {
      const username = field(form, 'username').value.trim();
      const password = field(form, 'password').value;
      if (password !== confirmation.value) {
        confirmation.setAttribute('aria-invalid', 'true');
        confirmation.focus();
        fail('The passwords must match.');
      }
      const code = invitation.disabled ? undefined : invitation.value.trim();
      field(form, 'password').value = '';
      field(form, 'confirmation').value = '';
      await api('register', null, { method: 'POST', body: { username, password, invitation: code }, json: true });
      form.reset();
      panel.open = false;
      const login = byId('login');
      field(login, 'username').value = username;
      field(login, 'password').focus();
      status('Account created. Sign in to enroll this browser, then manage your sessions in Account.');
    });
  }
  click('logout', () => disconnect(true));
  if (policy.oidcLogout) {
    byId('logout-provider').hidden = false;
    click('logout-provider', async () => {
      await disconnect(true);
      location.assign(policy.oidcLogout);
    });
  }
  byId('signin').hidden = false;
  status('');
  let previous;
  try { previous = JSON.parse(sessionStorage.getItem(sessionKey)); } catch { /* Invalid or unavailable session storage. */ }
  if (ssoToken && policy.passkeyProvider) {
    try {
      await acquireTab();
      await connect(await accountRequest('/login', { method: 'POST', payload: { type: 'm.login.token', token: ssoToken, initial_device_display_name: 'HEXFIELD browser' } }));
    } catch {
      releaseLock?.();
      releaseLock = undefined;
      status('Passkey sign-in could not finish. Start sign-in again.');
    }
  } else if (previous) {
    try {
      await acquireTab();
      await connect(previous);
    } catch (error) {
      sessionStorage.removeItem(sessionKey);
      releaseLock?.();
      releaseLock = undefined;
      status(error.message ?? 'The previous session could not be restored.');
    }
  }
}

boot().catch(() => status('The connected pilot could not load. Check the local server and browser support.'));
