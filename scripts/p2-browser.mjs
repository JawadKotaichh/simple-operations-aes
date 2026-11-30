import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { buildPackage, openPackage } from '../src/aesx-draft.js';

const origin = 'http://127.0.0.1:4174';
const user = process.env.PILOT_TEST_ALICE;
const password = process.env.PILOT_TEST_ALICE_PASSWORD;
if (!user || !password) throw new Error('Configure a fresh synthetic Connected account.');
const secret = '00112233445566778899AABBCCDDEEFF';
const payload = await buildPackage([{
  name: 'restore.txt', type: 'file', bytes: Buffer.from('synthetic Vault restore'),
}], { mode: 'key', secret });
const file = { name: 'restore.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(payload) };

const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL ?? 'msedge' });
async function signIn(page, name) {
  await page.goto(origin);
  const form = page.locator('#login');
  await form.locator('[name=username]').fill(user);
  await form.locator('[name=password]').fill(password);
  await form.locator('details>summary').click();
  await form.locator('[name=device]').fill(name);
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText('Matrix connected', { exact: true }).waitFor();
}

try {
  const context = await browser.newContext();
  context.on('dialog', dialog => dialog.accept());
  const page = await context.newPage();
  await signIn(page, 'Primary browser');
  await page.reload();
  await page.getByText('Matrix connected', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.locator('#account summary').getByText('Preferences', { exact: true }).click();
  await page.locator('[data-sync=package]').check();
  await page.getByRole('button', { name: 'Cloud Vault', exact: true }).click();
  await page.locator('.upload-panel>summary').click();
  await page.locator('#vault-upload input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: 'Review and upload' }).click();
  await page.getByText('Encrypted record uploaded.', { exact: true }).waitFor();
  const vaultDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download current' }).click();
  assert.equal(await readFile(await (await vaultDownload).path(), 'utf8'), payload);

  const workshop = await context.newPage();
  await workshop.goto('http://127.0.0.1:4173/protect');
  await workshop.locator('[data-content=text]').click();
  await workshop.locator('#protect-text').fill('synthetic Protect handoff');
  await workshop.locator('#protect-secret').fill('synthetic Protect share password');
  await workshop.getByRole('button', { name: 'Encrypt', exact: true }).click();
  const connectionOpened = workshop.waitForEvent('popup');
  await workshop.locator('#connect-sharing').click();
  const connection = await connectionOpened;
  await workshop.locator('#connected-sharing').waitFor();
  const popupPromise = workshop.waitForEvent('popup');
  await workshop.getByRole('button', { name: 'Create link', exact: true }).click();
  const popup = await popupPromise;
  await popup.getByRole('button', { name: 'Move staged package to the signed-in tab' }).click();
  await page.getByText('Package selected in Protect. Choose link options below and confirm creation.').waitFor();
  await page.getByRole('button', { name: 'Discard staged package' }).click();
  await popup.close();
  await connection.close();

  await page.getByRole('button', { name: 'Secure Links', exact: true }).click();
  await page.locator('#link-create input[type=file]').setInputFiles(file);
  await page.getByLabel('Maximum retrieval requests').fill('1');
  await page.getByRole('button', { name: 'Create retrieval link' }).click();
  await page.getByLabel('New link').waitFor();
  const link = await page.getByLabel('New link').inputValue();
  const guest = await browser.newPage();
  await guest.goto(link);
  const downloaded = guest.waitForEvent('download');
  await guest.getByRole('button', { name: 'Download ciphertext' }).click();
  const ciphertext = await readFile(await (await downloaded).path(), 'utf8');
  assert.equal(ciphertext, payload);
  const [entry] = await openPackage(ciphertext, secret);
  assert.equal(Buffer.from(entry.bytes).toString(), 'synthetic Vault restore');
  const denied = guest.waitForResponse(reply => reply.url() === origin + '/api/redeem');
  await guest.getByRole('button', { name: 'Download ciphertext' }).click();
  assert.equal((await denied).status(), 404);

  const secondary = await browser.newPage();
  await signIn(secondary, 'Secondary browser');
  const secondaryToken = await secondary.evaluate(() => JSON.parse(sessionStorage.getItem('hexfield.pilot.session')).access_token);
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.locator('#devices li').filter({ hasText: 'Secondary browser' }).getByRole('button', { name: 'Select for revocation' }).click();
  const revoke = page.locator('#revoke-device');
  await revoke.locator('[name=password]').fill(password);
  await revoke.getByRole('button').click();
  await page.getByText('Device revocation accepted.', { exact: true }).waitFor();
  const oldSession = await fetch(origin + '/_matrix/client/v3/account/whoami', { headers: { Authorization: 'Bearer ' + secondaryToken } });
  assert.equal(oldSession.status, 401);

  await page.getByRole('button', { name: 'Sign out and revoke this session' }).click();
  await page.getByText('Signed out of this Matrix session.', { exact: true }).waitFor();
  console.log('Passed session restore and revocation, Cloud Vault, Protect handoff and one-use Secure Link redemption.');
} finally {
  await browser.close();
}
