import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { setTimeout as delay } from 'node:timers/promises';

const username = process.env.PILOT_TEST_ALICE;
const password = process.env.PILOT_TEST_ALICE_PASSWORD;
if (!username || !password) throw new Error('Use a fresh synthetic account with the short-retention validation stack.');
const origin = 'http://127.0.0.1:4174';
const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL ?? 'msedge' });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.locator('#login [name=username]').fill(username);
  await page.locator('#login [name=password]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText('Matrix connected', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.locator('#account').getByText('Recovery', { exact: true }).click();
  await page.locator('#setup-recovery [name=password]').fill(password);
  await page.getByRole('button', { name: 'Set up encrypted recovery' }).click();
  await page.getByText('Protected recovery configured.', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Messenger', exact: true }).click();
  await page.locator('#create-room [name=type]').selectOption('group');
  await page.locator('#create-room [name=name]').fill('Synthetic retention room');
  await page.getByRole('button', { name: 'Create encrypted room' }).click();
  await page.getByText('Joined · Matrix Megolm encryption', { exact: true }).waitFor();
  async function send(label) {
    await page.locator('#compose textarea').fill(label);
    const sent = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().includes('/send/m.room.encrypted/'));
    await page.getByRole('button', { name: 'Send encrypted' }).click();
    const response = await sent;
    assert.equal(response.status(), 200);
    await page.getByText('Service accepted the encrypted event.', { exact: true }).waitFor();
    return { room: new URL(response.url()).pathname.split('/')[5], event: encodeURIComponent((await response.json()).event_id) };
  }
  const old = await send('Synthetic ciphertext to expire');
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('hexfield.pilot.session')).access_token);
  const fetchEvent = item => page.request.get(origin + '/_matrix/client/v3/rooms/' + item.room + '/event/' + item.event,
    { headers: { Authorization: 'Bearer ' + token } });
  assert.equal((await fetchEvent(old)).status(), 200);
  await delay(4500);
  const newer = await send('Synthetic forward extremity');
  const deadline = Date.now() + 25_000;
  let status = 200;
  while (status === 200 && Date.now() < deadline) {
    await delay(500);
    status = (await fetchEvent(old)).status();
  }
  assert.equal(status, 404);
  assert.equal((await fetchEvent(newer)).status(), 200);
  console.log('Passed Synapse scheduled ciphertext retention with a short synthetic lifetime and a newer forward extremity.');
} finally { await browser.close(); }
