import assert from 'node:assert/strict';
import { addAbortListener } from 'node:events';
import { chromium } from 'playwright';
import { buildPackage } from '../src/aesx-draft.js';

const user = process.env.PILOT_TEST_ALICE;
const password = process.env.PILOT_TEST_ALICE_PASSWORD;
if (!user || !password) throw new Error('Provide a fresh synthetic PILOT_TEST_ALICE account and password.');
const workshopOrigin = 'http://127.0.0.1:4173';
const pilotOrigin = 'http://127.0.0.1:4174';
const passphrase = 'synthetic workshop passphrase only';
const recipeKey = 'hexfield-public-recipes-v1';
const progressKey = 'hexfield-learning-v1';
const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL ?? 'msedge' });

async function connection(context, pendingRecipe, progress) {
  const workshop = await context.newPage();
  await workshop.goto(workshopOrigin + '/help#workshop-sync');
  if (pendingRecipe || progress) await workshop.evaluate(({ recipeKey, progressKey, pendingRecipe, progress }) => {
    if (pendingRecipe) localStorage.setItem(recipeKey, JSON.stringify([pendingRecipe]));
    if (progress) localStorage.setItem(progressKey, JSON.stringify(progress));
  }, { recipeKey, progressKey, pendingRecipe, progress });
  await workshop.getByText('Connect to Workshop sync', { exact: true }).click();
  const popup = workshop.waitForEvent('popup');
  await workshop.getByRole('button', { name: 'Open connected workspace' }).click();
  const pilot = await popup;
  await pilot.locator('#login [name=username]').fill(user);
  await pilot.locator('#login [name=password]').fill(password);
  await pilot.getByRole('button', { name: 'Sign in', exact: true }).click();
  await pilot.getByText('Matrix connected', { exact: true }).waitFor();
  await pilot.getByRole('button', { name: 'Account', exact: true }).click();
  await pilot.locator('#account summary').getByText('Preferences', { exact: true }).click();
  await pilot.locator('[data-sync=experiment]').check();
  await pilot.locator('[data-sync=progress]').check();
  await pilot.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  await pilot.locator('#workshop-sync-panel>summary').click();
  await pilot.getByLabel('Workshop sync passphrase').fill(passphrase);
  await pilot.getByRole('button', { name: 'Unlock Workshop sync' }).click();
  return { workshop, pilot };
}

try {
  const ready = await fetch(workshopOrigin + '/help', { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!ready?.ok) throw new Error('Start the connected stack with npm run start:connected.');
  const first = await browser.newContext();
  const other = await browser.newContext();
  first.on('dialog', dialog => dialog.accept());
  const recipe = { fixture: 'fips-197-aes128-v1', target: 'message', bit: 87 };
  const progress = { completed: [0, 2], challengeBest: 8, password: 'synthetic unexpected field' };
  const { workshop, pilot } = await connection(first, recipe, progress);
  await pilot.getByText('Public Playground recipes · Encrypted & synced', { exact: true }).waitFor();
  await pilot.getByText('Academy progress · Encrypted & synced', { exact: true }).waitFor();
  const session = await pilot.evaluate(() => JSON.parse(sessionStorage.getItem('hexfield.pilot.session')));
  const headers = { Authorization: 'Bearer ' + session.access_token };
  const record = await (await pilot.request.get(pilotOrigin + '/api/workshop/progress', { headers })).json();
  const raw = await (await pilot.request.get(pilotOrigin + '/api/vault/' + record.id, { headers })).text();
  assert.ok(raw.split('.').length === 5);
  assert.equal(raw.includes('synthetic unexpected field'), false);
  let verifyErasedMedia;
  if (process.env.PILOT_TEST_MEDIA_ERASURE === '1') {
    const sample = await buildPackage([{ name: 'fixture', bytes: Buffer.from('synthetic attachment'), type: 'file' }], {
      mode: 'key', secret: '00112233445566778899AABBCCDDEEFF',
    });
    const uploaded = await pilot.request.post(pilotOrigin + '/_matrix/media/v3/upload', {
      headers: { ...headers, 'Content-Type': 'application/octet-stream' }, data: Buffer.from(sample),
    });
    assert.equal(uploaded.status(), 200);
    const media = (await uploaded.json()).content_uri.replace('mxc://', '');
    const login = await pilot.request.post(pilotOrigin + '/_matrix/client/v3/login', {
      data: { type: 'm.login.password', identifier: { type: 'm.id.user', user: process.env.PILOT_TEST_BOB },
        password: process.env.PILOT_TEST_BOB_PASSWORD },
    });
    assert.equal(login.status(), 200);
    const observer = { Authorization: 'Bearer ' + (await login.json()).access_token };
    const getMedia = () => pilot.request.get(pilotOrigin + '/_matrix/client/v1/media/download/' + media, { headers: observer });
    assert.equal((await getMedia()).status(), 200);
    verifyErasedMedia = async () => {
      const end = Date.now() + 15_000;
      while (Date.now() < end) {
        if ((await getMedia()).status() === 404) return true;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return false;
    };
  }
  const conflictRecipe = { ...recipe, bit: 19 };
  const second = await connection(other, conflictRecipe);
  await second.pilot.getByText('Academy progress · Encrypted & synced', { exact: true }).waitFor();
  await second.pilot.getByRole('button', { name: 'Keep both', exact: true }).click();
  await second.workshop.waitForFunction(({ key, bit }) => JSON.parse(localStorage.getItem(key))?.[0]?.bit === bit, { key: recipeKey, bit: 87 });
  const stored = await second.workshop.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey);
  assert.equal(stored.challengeBest, 8);
  assert.equal(stored.password, undefined);
  await workshop.evaluate(({ key, recipe }) => localStorage.setItem(key, JSON.stringify([recipe])), { key: recipeKey, recipe: { ...recipe, bit: 93 } });
  await second.workshop.waitForFunction(({ key, bit }) => JSON.parse(localStorage.getItem(key))?.[0]?.bit === bit, { key: recipeKey, bit: 93 });
  await second.pilot.evaluate(() => {
    const fetchBefore = window.fetch;
    window.fetch = function (url, options) {
      if (url === '/api/workshop/experiment' && options?.method === 'GET') {
        window.pendingWorkshopRequest = true;
        return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => {
          window.cancelledWorkshopRequest = true;
          reject(options.signal.reason);
        }, { once: true }));
      }
      return fetchBefore.call(window, url, options);
    };
  });
  await second.pilot.waitForFunction(() => window.pendingWorkshopRequest);
  await second.pilot.getByRole('button', { name: 'Pause and lock Workshop sync' }).click();
  await second.pilot.waitForFunction(() => window.cancelledWorkshopRequest);
  await second.pilot.getByText('Public Playground recipes · Local only', { exact: true }).waitFor();

  const inline = await browser.newContext();
  inline.on('dialog', dialog => dialog.accept());
  const tab = await inline.newPage();
  await tab.goto(pilotOrigin);
  await tab.locator('#login [name=username]').fill(user);
  await tab.locator('#login [name=password]').fill(password);
  await tab.getByRole('button', { name: 'Sign in', exact: true }).click();
  await tab.getByText('Matrix connected', { exact: true }).waitFor();
  await tab.getByRole('button', { name: 'Account', exact: true }).click();
  await tab.locator('#account summary').getByText('Preferences', { exact: true }).click();
  await tab.locator('[data-sync=preferences]').check();
  await tab.locator('[data-sync=progress]').check();
  await tab.locator('[data-sync=package]').check();
  await tab.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  await tab.getByText('Automatic Workshop sync', { exact: true }).click();
  await tab.getByLabel('Workshop sync passphrase').fill(passphrase);
  await tab.getByRole('button', { name: 'Unlock Workshop sync' }).click();
  await tab.getByText('Academy progress · Encrypted & synced', { exact: true }).waitFor();
  await tab.getByText('Workshop appearance · Encrypted & synced', { exact: true }).waitFor();
  assert.equal(await tab.evaluate(key => JSON.parse(localStorage.getItem(key)).challengeBest, progressKey), 8);
  await tab.getByText('Open Workshop in this tab', { exact: true }).click();
  const embedded = tab.frameLocator('iframe[title="HEXFIELD Workshop"]');
  await embedded.getByRole('button', { name: 'Switch to light theme' }).click();
  await tab.waitForFunction(() => localStorage.getItem('hexfield-appearance') === 'light');
  await tab.waitForFunction(async () => {
    const { access_token: accessToken } = JSON.parse(sessionStorage.getItem('hexfield.pilot.session'));
    const response = await fetch('/api/workshop/preferences', { headers: { Authorization: 'Bearer ' + accessToken } });
    return response.ok && (await response.json())?.revision >= 2;
  }, null, { polling: 500 });
  await embedded.locator('header nav').getByRole('link', { name: 'Encrypt & Open' }).click();
  await embedded.locator('[data-content=text]').click();
  await embedded.locator('#protect-text').fill('synthetic Vault transfer');
  await embedded.locator('#protect-secret').fill(passphrase);
  await embedded.getByRole('button', { name: 'Encrypt', exact: true }).click();
  await embedded.locator('.save-file-options>summary').click();
  await embedded.locator('#vault-save').click();
  await embedded.locator('#save-file-status').getByText('Saved ✓', { exact: true }).waitFor();
  await embedded.getByRole('link', { name: 'View saved files' }).click();
  await embedded.getByRole('button', { name: 'Copy to Cloud Vault' }).click();
  await embedded.getByText('Encrypted package copied to Cloud Vault.', { exact: true }).waitFor();
  await tab.locator('#records').getByText(/^package .* Encrypted & synced/).waitFor();
  await tab.getByRole('button', { name: 'Pause and lock Workshop sync' }).click();
  await inline.close();
  await pilot.getByRole('button', { name: 'Account', exact: true }).click();
  if (process.env.PILOT_TEST_BACKUP_ERASURE === '1') {
    await pilot.locator('#account summary').getByText('Recovery', { exact: true }).click();
    await pilot.locator('#setup-recovery [name=password]').fill(password);
    await pilot.getByRole('button', { name: 'Set up encrypted recovery' }).click();
    await pilot.getByText('Protected recovery configured.', { exact: false }).waitFor();
    const backup = await pilot.request.get(pilotOrigin + '/_matrix/client/v3/room_keys/version', { headers });
    assert.equal(backup.status(), 200);
    assert.ok((await backup.json()).version);
    await pilot.getByRole('button', { name: 'Hide recovery key' }).click();
  }
  await pilot.getByText('Data and account', { exact: true }).click();
  const deletion = pilot.locator('#delete-account');
  await deletion.getByLabel('Type your complete Matrix account ID').fill(session.user_id);
  await deletion.getByLabel('Account password').fill(password);
  await deletion.getByRole('button', { name: 'Delete my account' }).click();
  await pilot.getByText('Account deactivated. Hosted Vault records and share links were removed.', { exact: true }).waitFor();
  const response = await pilot.request.get(pilotOrigin + '/api/vault', { headers });
  assert.equal(response.status(), 401);
  if (verifyErasedMedia) {
    assert.equal(await verifyErasedMedia(), true);
    console.log('Passed removal of uploaded media after account erasure.');
  }
  if (process.env.PILOT_TEST_PUSH_WORKER === '1') {
    await first.grantPermissions(['notifications'], { origin: pilotOrigin });
    const cdp = await first.newCDPSession(pilot);
    await cdp.send('ServiceWorker.enable');
    const registered = new Promise((resolve, reject) => {
      const alarm = addAbortListener(AbortSignal.timeout(10_000), () => reject(new Error('Push worker registration was not reported.')));
      cdp.on('ServiceWorker.workerRegistrationUpdated', event => {
        const registration = event.registrations.find(item => item.scopeURL === pilotOrigin + '/');
        if (registration) {
          alarm[Symbol.dispose]();
          resolve(registration.registrationId);
        }
      });
    });
    await pilot.evaluate(async () => {
      await navigator.serviceWorker.register('/push-worker.js');
      await navigator.serviceWorker.ready;
    });
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: pilotOrigin, registrationId: await registered, data: 'synthetic confidential payload' });
    await pilot.waitForFunction(async () => (await (await navigator.serviceWorker.ready).getNotifications())
      .some(item => item.body === 'You have new activity in the connected workspace.'));
    console.log('Passed generic notification rendering in the browser push worker.');
  }
  console.log('Passed linked and same-tab Workshop sync, encrypted payloads, conflict copy and authenticated account deactivation.');
} finally {
  await browser.close();
}
