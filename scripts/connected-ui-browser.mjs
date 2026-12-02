import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { createPilotServer } from '../pilot/server.mjs';
import { loadPolicy } from '../pilot/policy.mjs';
import { openStore } from '../pilot/store.mjs';
import { createGithubSignIn } from '../pilot/github.mjs';
import { inspectPackage } from '../src/aesx-draft.js';

// The real app and local sessions run against isolated SQLite. Only GitHub's responses are simulated.
const policy = loadPolicy({});
const store = openStore(':memory:', policy);
const github = createGithubSignIn({ clientId: 'fixture', clientSecret: 'fixture-secret',
  request: async url => url.endsWith('/access_token') ? Response.json({ access_token: 'fixture-github-token' }) :
    Response.json({ id: 123, login: 'fixture' }),
});
const server = createPilotServer({ store, policy, github });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), chromiumSandbox: true });
  const context = await browser.newContext({ viewport: { width: 1484, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const documents = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.resourceType() === 'document') documents.push(request.url()); });
  await page.addInitScript({ content: axe.source });
  const origin = 'http://127.0.0.1:' + server.address().port;
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await page.goto(origin + '/lab');
  const message = 'AABBCCDDEEFF00112233445566778899';
  await page.locator('#message').fill(message);
  await page.locator('#round-buttons button').nth(4).click();
  await page.evaluate(() => { document.documentElement.dataset.navigationProbe = 'original'; });
  await page.locator('header').getByRole('link', { name: 'Connected', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, '/connected');
  await page.locator('#signin').waitFor({ state: 'visible' });
  await page.goBack();
  await page.waitForURL(origin + '/lab');
  assert.equal(await page.locator('#message').inputValue(), message);
  assert.equal(await page.locator('#round-buttons button').nth(4).getAttribute('aria-pressed'), 'true');
  await page.goForward();
  await page.waitForURL(origin + '/connected');
  assert.equal(await page.locator('html').getAttribute('data-navigation-probe'), 'original');
  assert.deepEqual(documents, [origin + '/lab']);
  assert.equal(await page.getByRole('link', { name: 'Continue with GitHub' }).isVisible(), true);
  assert.equal(await page.locator('#github-unavailable').isVisible(), false);
  await page.screenshot({ path: join(tmpdir(), 'hexfield-connected-signin.png') });
  for (const width of [320, 390, 768, 1484]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Sign-in at ${width}px`);
  }
  await page.setViewportSize({ width: 1484, height: 900 });
  const audit = async name => {
    const results = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
    assert.deepEqual(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), [], name);
  };
  await audit('Sign-in');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await audit('Sign-in, light theme');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.evaluate(() => {
    document.querySelector('#signin').hidden = true;
    document.querySelector('#workspace').hidden = false;
  });
  for (const panel of ['files', 'shares', 'account']) {
    await page.evaluate(id => {
      for (const control of document.querySelectorAll('#workspace nav [data-panel]')) {
        control.setAttribute('aria-pressed', String(control.dataset.panel === id));
        document.getElementById(control.dataset.panel).hidden = control.dataset.panel !== id;
      }
    }, panel);
    await audit(panel);
    await page.screenshot({ path: join(tmpdir(), `hexfield-connected-${panel}.png`) });
    for (const width of [320, 390, 768, 1484]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator(`#${panel} details`).evaluateAll(details => details.forEach(item => { item.open = true; }));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${panel} at ${width}px`);
    }
  }
  await context.route(url => url.origin === 'https://github.com' && url.pathname === '/login/oauth/authorize', route => {
    const authorize = new URL(route.request().url());
    const callback = new URL(authorize.searchParams.get('redirect_uri'));
    callback.search = new URLSearchParams({ code: 'fixture-code', state: authorize.searchParams.get('state') });
    return route.fulfill({ status: 302, headers: { Location: callback.href } });
  });
  await page.reload();
  const signIn = page.getByRole('link', { name: 'Continue with GitHub' });
  await signIn.waitFor();
  const authorization = await page.request.get(origin + await signIn.getAttribute('href'), { maxRedirects: 0 });
  assert.equal(authorization.status(), 302);
  await page.goto(authorization.headers().location);
  await page.locator('#workspace').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#connection').textContent(), '@fixture');
  assert.equal(await page.locator('button[data-panel=files]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.cookie.includes('hexfield=')), false);
  const workshop = await context.newPage();
  await workshop.goto(origin + '/protect');
  await workshop.locator('#protect-files').setInputFiles({ name: 'share.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic share connection') });
  await workshop.locator('#protect-secret').fill('synthetic share passphrase');
  await workshop.locator('#protect-form button[type=submit]').click();
  await workshop.locator('#protect-result').waitFor();
  const connected = workshop;
  const sharing = connected.waitForRequest(request => request.url().endsWith('/api/links') && request.method() === 'POST');
  await connected.locator('#package-link').click();
  const sent = (await sharing).postData();
  assert.equal(inspectPackage(sent), 'password');
  assert.equal(sent.includes('synthetic share passphrase') || sent.includes('synthetic share connection'), false);
  await connected.locator('#share-url').waitFor();
  const share = new URL(await connected.locator('#share-url').inputValue());
  assert.equal(share.pathname, '/connected');
  assert.match(share.hash, /^#share=[\w-]{43}$/);
  await connected.getByRole('button', { name: 'Copy link' }).click();
  await connected.getByText('Link copied.', { exact: true }).waitFor();
  assert.equal(await connected.evaluate(() => navigator.clipboard.readText()), share.href);
  await connected.close();
  const recipient = await context.newPage();
  await recipient.goto(share.href);
  await recipient.getByRole('button', { name: 'Download ciphertext' }).waitFor();
  assert.equal(await recipient.locator('#workspace').isVisible(), false);
  const redeeming = recipient.waitForEvent('download');
  await recipient.getByRole('button', { name: 'Download ciphertext' }).click();
  assert.equal(inspectPackage(await readFile(await (await redeeming).path(), 'utf8')), 'password');
  await recipient.close();

  const accountTab = page.getByRole('button', { name: 'Account', exact: true });
  assert.equal(await page.getByRole('button', { name: 'Cloud Vault', exact: true }).count(), 0);
  await accountTab.click();
  assert.deepEqual(await page.locator('#account button').allTextContents(), ['Sign out']);

  const fileTab = page.getByRole('button', { name: 'File Storage', exact: true });
  await fileTab.click();
  await page.getByText('No files yet.', { exact: true }).waitFor();
  const documentCount = documents.length;
  await page.locator('header').getByRole('link', { name: 'Lab', exact: true }).click();
  await page.locator('header').getByRole('link', { name: 'Connected', exact: true }).click();
  assert.equal(documents.length, documentCount);
  assert.equal(await fileTab.getAttribute('aria-pressed'), 'true');
  const name = 'résumé.bin';
  const original = Buffer.concat([Buffer.from('synthetic unordered bytes'), Buffer.from([0, 255, 128, 13, 10])]);
  const password = 'synthetic file passphrase';
  await page.locator('#file-upload [name=file]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: original });
  await page.locator('#file-upload [name=password]').fill(password);
  const uploading = page.waitForRequest(request => request.url().endsWith('/api/files') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Upload' }).click();
  const upload = await uploading;
  const body = upload.postData();
  assert.equal(inspectPackage(body), 'password');
  assert.equal(body.includes(password) || JSON.stringify(upload.headers()).includes(password), false);
  assert.equal(body.includes('synthetic unordered bytes'), false);
  await page.getByText('File stored.', { exact: true }).waitFor();
  await page.getByText(name, { exact: true }).waitFor();
  await page.reload();
  await fileTab.click();
  await page.getByRole('button', { name: 'Download ' + name, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Unlock file' });
  await audit('Unlock file');
  const unlockPassword = dialog.getByLabel('File password');
  const unlockButton = dialog.getByRole('button', { name: 'Download', exact: true });
  let downloads = 0;
  page.on('download', () => { downloads += 1; });
  await unlockPassword.fill('synthetic wrong password');
  await unlockButton.click();
  await dialog.getByText('Could not unlock this file. Check your file password.', { exact: true }).waitFor();
  assert.equal(downloads, 0);
  await unlockPassword.fill(password);
  const downloading = page.waitForEvent('download');
  await unlockButton.click();
  const downloaded = await downloading;
  assert.equal(downloaded.suggestedFilename(), name);
  assert.deepEqual(await readFile(await downloaded.path()), original);
  await dialog.waitFor({ state: 'hidden' });
  page.once('dialog', confirmation => void confirmation.accept());
  await page.getByRole('button', { name: 'Delete ' + name, exact: true }).click();
  await page.getByText('No files yet.', { exact: true }).waitFor();
  await accountTab.click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn.waitFor();
  assert.equal(await (await page.request.get(origin + '/api/session')).json(), null);

  await page.goto(origin + '/protect');
  await page.locator('#protect-files').setInputFiles({ name: 'guest.txt', mimeType: 'text/plain', buffer: Buffer.from('guest share') });
  await page.locator('#protect-access').selectOption('generated');
  await page.locator('#protect-form button[type=submit]').click();
  await page.locator('#protect-result').waitFor();
  await page.locator('#package-link').click();
  const guestSignIn = page.getByRole('link', { name: 'Continue with GitHub' });
  await guestSignIn.waitFor();
  await context.route(url => url.origin === origin && url.pathname === '/auth/github' && url.searchParams.get('from') === 'protect-link', async route => {
    const begin = await route.fetch({ maxRedirects: 0 });
    const authorize = new URL(begin.headers().location);
    const callback = new URL(authorize.searchParams.get('redirect_uri'));
    callback.search = new URLSearchParams({ code: 'fixture-code', state: authorize.searchParams.get('state') });
    await route.fulfill({ response: begin, headers: { ...begin.headers(), location: callback.href } });
  });
  const signingIn = page.waitForEvent('popup');
  await guestSignIn.click();
  const loginTab = await signingIn;
  await loginTab.waitForURL(origin + '/connected#protect-link');
  await page.locator('#share-url').waitFor();
  assert.equal(await page.locator('#link-create').isVisible(), false);
  assert.match(await page.locator('#share-url').inputValue(), /#share=[\w-]{43}$/);
  await loginTab.close();

  assert.deepEqual(errors, []);
  console.log('Passed same-origin navigation, GitHub sign-in, responsive panels, automatic sharing before and after sign-in, and encrypted File Storage.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await store.close();
}
