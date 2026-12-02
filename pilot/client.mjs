import { api, setupStorage } from './storage-ui.mjs';
import { setupProtectShare } from './protect-share.mjs';
import { byId, click, status } from './ui.mjs';
import { accountSession } from './session.mjs';

let workspace;
let redeemToken;
let activationVersion = 0;
let pendingShare;

export function prepareSecureShare(packageText) {
  pendingShare = packageText;
}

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
  let client;
  const getClient = () => client;
  const storage = setupStorage(getClient);
  const protectShare = setupProtectShare(getClient, storage, showPage, new URL(policy.workshopOrigin, location.origin).origin);
  const signIn = byId('github-signin');
  let loginCheck = 0;

  function isSharing() {
    return location.pathname === '/connected' &&
      ['#protect-share', '#protect-link'].includes(location.hash);
  }

  signIn.addEventListener('click', () => {
    if (signIn.target !== '_blank') return;
    const check = ++loginCheck;
    const deadline = Date.now() + 10 * 60_000;
    async function checkSession() {
      if (check !== loginCheck || !isSharing() || Date.now() >= deadline) return;
      const session = await api('session').catch(() => null);
      if (check !== loginCheck || !isSharing()) return;
      if (session) {
        try {
          await activateConnected();
          return;
        } catch {
          if (check !== loginCheck) return;
        }
      }
      setTimeout(checkSession, 1200);
    }
    setTimeout(checkSession, 1200);
  });

  function showPage(id, focus = false) {
    for (const control of byId('workspace').querySelectorAll('nav [data-panel]')) {
      control.setAttribute('aria-pressed', String(control.dataset.panel === id));
      byId(control.dataset.panel).hidden = control.dataset.panel !== id;
    }
    if (focus) byId(id + '-heading').focus();
    if (id === 'files') void storage.refreshFiles();
    if (id === 'shares') void storage.refreshLinks();
  }

  for (const control of byId('workspace').querySelectorAll('nav [data-panel]')) {
    control.addEventListener('click', () => showPage(control.dataset.panel, true));
  }

  function disconnect() {
    activationVersion += 1;
    client = undefined;
    byId('workspace').hidden = true;
    byId('signin').hidden = false;
    byId('connection').textContent = '';
    protectShare.clear();
    storage.clear();
  }

  window.addEventListener('hexfield-session-expired', event => {
    if (client && event.detail === client.getSessionId()) {
      disconnect();
      status('Your session ended. Sign in again.');
    }
  });
  click('logout', async () => {
    if (!client) return;
    await client.logout();
    disconnect();
    status('Signed out.');
  });

  return (url, session) => {
    const fromProtect = isSharing() && Boolean(pendingShare || url.hash === '#protect-share' || window.opener);
    signIn.href = '/auth/github' + (fromProtect ? '?from=protect-link' : '');
    signIn.target = fromProtect ? '_blank' : '_self';
    signIn.rel = 'noopener';
    signIn.hidden = !policy.githubSignIn;
    byId('share-signin-hint').hidden = !policy.githubSignIn || !fromProtect;
    byId('github-unavailable').hidden = policy.githubSignIn;

    if (session) {
      loginCheck += 1;
      const newSession = client?.getSessionId() !== session.id;
      if (newSession) {
        if (client) disconnect();
        client = accountSession(session);
        byId('connection').textContent = '@' + session.login;
        status('');
      }
      byId('signin').hidden = true;
      byId('workspace').hidden = false;
      if (newSession) showPage('files');
      if (fromProtect && pendingShare) {
        protectShare.stage(pendingShare);
        pendingShare = undefined;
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
