import { createClient } from 'matrix-js-sdk';
import { CryptoEvent, OnlySignedDevicesIsolationMode } from 'matrix-js-sdk/lib/crypto-api/index.js';
import { initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';
import { api, setupStorage } from './storage-ui.mjs';
import { setupMessenger } from './messenger.mjs';
import { setupAccount } from './account.mjs';
import { setupWorkshopSync } from './workshop-ui.mjs';
import { setupPush } from './push-ui.mjs';
import { setupProtectShare } from './protect-share.mjs';
import { byId, click, element, fail, field, status, submit } from './ui.mjs';
import { VAULT_CHANNEL, WORKSHOP_CHANNEL } from '../src/workshop-sync.js';

const sessionKey = 'hexfield.pilot.session';
const sas = 'm.sas.v1';
const noticeTypes = ['message', 'attachment', 'link', 'sync', 'security'];
const noop = () => {};
const logger = { trace: noop, debug: noop, info: noop, warn: noop, error: noop, getChild: () => logger };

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
  let recoveryBytes;
  let secretKeyId;
  let releaseLock;
  let session;
  const getClient = () => client;
  const initialPreferences = () => ({ notifications: false, notice: {}, receipts: false, drafts: false, sync: {} });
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

  function forgetRecovery() {
    recoveryBytes?.fill(0);
    recoveryBytes = undefined;
    secretKeyId = undefined;
  }
  const recovery = {
    set(bytes) {
      forgetRecovery();
      // The SDK's generated key remains usable for the duration of its own operation.
      recoveryBytes = bytes.slice();
    },
    forget: forgetRecovery,
  };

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
  const push = setupPush(policy, getClient);
  const account = setupAccount(getClient, recovery, storage, policy, async user => {
    try { localStorage.removeItem('hexfield.pilot.preferences.' + user); } catch { /* Browser storage can be unavailable. */ }
    await disconnect(false);
    status('Account deactivated. Hosted Vault records and share links were removed.');
  });
  const messenger = setupMessenger(getClient, policy, getPreferences, account.verify, notice);
  const protectShare = setupProtectShare(getClient, messenger, storage, showPage, new URL(policy.workshopOrigin, location.origin).origin);

  function showPage(id, focus = false) {
    for (const control of byId('workspace').querySelectorAll('nav [data-page]')) {
      control.setAttribute('aria-pressed', String(control.dataset.page === id));
      byId(control.dataset.page).hidden = control.dataset.page !== id;
    }
    if (focus) byId(id + '-heading').focus();
    if (id === 'vault') void storage.refreshVault().catch(() => status('Cloud Vault unavailable.'));
    if (id === 'shares') void storage.refreshLinks().catch(() => status('Secure Links unavailable.'));
    if (id === 'account') void account.refresh().catch(() => status('Device or backup information unavailable.'));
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
      preferences.receipts = value?.receipts === true;
      preferences.drafts = value?.drafts === true;
      for (const name of ['package', 'experiment', 'progress', 'preferences']) preferences.sync[name] = value?.sync?.[name] === true;
    } catch { /* Browser storage is optional for preferences. */ }
    byId('notifications').checked = preferences.notifications;
    for (const control of byId('notice-types').querySelectorAll('[data-notice]')) {
      control.checked = preferences.notice[control.dataset.notice] !== false;
      control.disabled = !preferences.notifications;
    }
    byId('receipts').checked = preferences.receipts;
    byId('drafts').checked = preferences.drafts;
    for (const checkbox of document.querySelectorAll('[data-sync]')) checkbox.checked = preferences.sync[checkbox.dataset.sync];
  }

  for (const checkbox of document.querySelectorAll('#notifications, #receipts, #drafts, [data-sync], [data-notice]')) {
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
      if (checkbox.id === 'drafts') void messenger.draftPreference(client).catch(() => status('Local draft storage is unavailable.'));
    });
  }
  click('clear-activity', () => byId('activity').replaceChildren());

  function acquireTab() {
    if (!navigator.locks) fail('Web Locks are required for the pilot crypto store.');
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
    const next = createClient({
      baseUrl: location.origin,
      accessToken: result.access_token,
      userId: result.user_id,
      deviceId: result.device_id,
      logger,
      verificationMethods: [sas],
      cryptoCallbacks: {
        cacheSecretStorageKey: (keyId, _description, key) => {
          recovery.set(key);
          secretKeyId = keyId;
        },
        getSecretStorageKey: async ({ keys }) => {
          if (!recoveryBytes) return null;
          const id = secretKeyId ?? await next.secretStorage.getDefaultKeyId();
          return id && Object.hasOwn(keys, id) && recoveryBytes ? [id, recoveryBytes.slice()] : null;
        },
      },
    });
    try {
      await initAsync(new URL('/matrix_sdk_crypto_wasm_bg.wasm', location.origin));
      await next.initRustCrypto({ cryptoDatabasePrefix: 'hexfield-pilot:' + result.user_id + ':' + result.device_id });
      const crypto = next.getCrypto();
      crypto.setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
      client = next;
      messenger.attach(next);
      next.on(CryptoEvent.VerificationRequestReceived, account.verify);
      next.on(CryptoEvent.UserTrustStatusChanged, (id, trust) => {
        if (getClient() !== next) return;
        messenger.trustChanged();
        protectShare.refreshRooms();
        if (trust?.needsUserApproval) notice('security', 'A verified identity changed. Review it before sending.');
        if (!byId('account').hidden) void account.refresh().catch(() => {});
      });
      next.on('sync', state => {
        if (getClient() !== next) return;
        const badge = byId('connection');
        badge.textContent = ['PREPARED', 'SYNCING'].includes(state) ? 'Matrix connected' :
          'Matrix sync: ' + state.toLowerCase();
        protectShare.refreshRooms();
      });
      next.on('Session.logged_out', () => {
        if (getClient() === next) void disconnect(false).then(() => status('This Matrix session expired or was revoked.'));
      });
      await next.startClient({ initialSyncLimit: 40 });
      try { sessionStorage.setItem(sessionKey, JSON.stringify(result)); } catch { /* Session can remain in memory. */ }
      loadPreferences(result.user_id);
      byId('signin').hidden = true;
      byId('workspace').hidden = false;
      const fromWorkshop = location.hash === '#workshop' && window.opener;
      showPage(fromWorkshop ? 'vault' : 'messenger');
      byId('workshop-sync-panel').open = Boolean(fromWorkshop);
      protectShare.show();
      status('Signed in. Verify this device and recipients before sending.');
    } catch (error) {
      next.stopClient();
      if (getClient() === next) client = undefined;
      throw error;
    }
  }

  async function disconnect(remote) {
    const previous = client;
    if (!previous) return;
    workshop.stop();
    if (remote) {
      await push.disable?.(previous).catch(() => {});
      await previous.logout();
    }
    client = undefined;
    previous.stopClient();
    byId('workspace').hidden = true;
    byId('signin').hidden = false;
    byId('connection').textContent = '';
    forgetRecovery();
    sessionStorage.removeItem(sessionKey);
    account.clear();
    messenger.clear();
    const localCleanup = messenger.clearLocal(previous).catch(() => false);
    protectShare.clear();
    storage.clear();
    byId('activity').replaceChildren();
    seen.clear();
    session = undefined;
    releaseLock?.();
    releaseLock = undefined;
    try {
      await previous.clearStores({ cryptoDatabasePrefix: 'hexfield-pilot:' + previous.getUserId() + ':' + previous.getDeviceId() });
    } catch {
      status('Signed out. Browser key storage cleanup failed.');
      return;
    }
    status(await localCleanup === false ? 'Signed out. Local message cleanup failed.' : 'Signed out of this Matrix session.');
  }

  const starter = () => createClient({ baseUrl: location.origin, logger });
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
      location.assign(starter().getSsoLoginUrl(location.origin + '/?sso=' + state, 'sso', 'oidc-hexfield'));
    });
    byId('passkey-signin').hidden = false;
  }
  submit('login', async form => {
    await acquireTab();
    const password = field(form, 'password').value;
    field(form, 'password').value = '';
    const username = field(form, 'username').value.trim();
    const device = field(form, 'device').value.trim();
    const login = starter();
    try {
      const result = await login.loginRequest({
        type: 'm.login.password',
        identifier: { type: 'm.id.user', user: username },
        password,
        initial_device_display_name: device,
      });
      await connect(result);
    } catch (error) {
      if (session) {
        await createClient({ baseUrl: location.origin, accessToken: session.access_token }).logout().catch(() => {});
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
      status('Account created. Sign in to enroll this browser, then set up encrypted recovery in Account and privacy.');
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
      await connect(await starter().loginRequest({ type: 'm.login.token', token: ssoToken, initial_device_display_name: 'HEXFIELD browser' }));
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
