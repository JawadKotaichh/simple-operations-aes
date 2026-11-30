import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const upstream = 'http://127.0.0.1:8008';
const origin = 'http://127.0.0.1:4174';
const admin = process.env.PILOT_TEST_ADMIN;
const password = process.env.PILOT_TEST_ADMIN_PASSWORD;
if (!admin || !password) throw new Error('Configure a fresh synthetic Synapse administrator.');

const post = (url, body, token) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  body: JSON.stringify(body), signal: AbortSignal.timeout(12_000), redirect: 'error',
});
const credentials = (user, password) => ({ type: 'm.login.password', identifier: { type: 'm.id.user', user }, password });
const login = await post(upstream + '/_matrix/client/v3/login', credentials(admin, password));
assert.equal(login.status, 200);
const { access_token: token } = await login.json();
try {
  const accounts = ['ALICE', 'BOB'].map(name => ({
    username: process.env['PILOT_TEST_' + name], password: process.env['PILOT_TEST_' + name + '_PASSWORD'],
  }));
  assert.ok(accounts.every(account => account.username && account.password));
  const inviteResponse = await post(upstream + '/_synapse/admin/v1/registration_tokens/new', { uses_allowed: 2 }, token);
  assert.equal(inviteResponse.status, 200);
  const { token: invitation } = await inviteResponse.json();
  const register = async account => {
    const reply = await post(origin + '/api/register', { ...account, invitation });
    assert.equal(reply.status, 201, await reply.text());
  };
  await Promise.all(accounts.map(register));
  const reused = await post(origin + '/api/register', { ...accounts[0], username: 'reused-invitation-fixture', invitation });
  assert.equal(reused.status, 403);
  console.log('Native Synapse accepted two concurrent invite registrations and rejected reuse of the exhausted token.');

  const singleInvite = await post(upstream + '/_synapse/admin/v1/registration_tokens/new', { uses_allowed: 1 }, token);
  assert.equal(singleInvite.status, 200);
  const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL ?? 'msedge' });
  try {
    const page = await browser.newPage();
    await page.goto(origin);
    await page.getByText('Create an account', { exact: true }).click();
    const form = page.locator('#register');
    const syntheticPassword = 'synthetic-browser-registration';
    await form.getByLabel('Username', { exact: true }).fill('registration-browser');
    await form.getByLabel('Password', { exact: true }).fill(syntheticPassword);
    await form.getByLabel('Confirm password', { exact: true }).fill(syntheticPassword);
    await form.getByLabel('Invitation code', { exact: true }).fill((await singleInvite.json()).token);
    await form.getByRole('button', { name: 'Create account' }).click();
    await page.getByText(/Account created\. Sign in to enroll/).waitFor();
    const loginForm = page.locator('#login');
    assert.equal(await loginForm.getByLabel('Username', { exact: true }).inputValue(), 'registration-browser');
    assert.equal(await loginForm.getByLabel('Password').evaluate(input => input === document.activeElement), true);
    await loginForm.getByLabel('Password').fill(syntheticPassword);
    await loginForm.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByText('Matrix connected', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Account', exact: true }).click();
    await page.locator('#account summary').getByText('Password', { exact: true }).click();
    const change = page.locator('#change-password');
    await change.getByLabel('Current password', { exact: true }).fill(syntheticPassword);
    await change.getByLabel('New password', { exact: true }).fill(syntheticPassword + '-changed');
    await change.getByLabel('Confirm new password', { exact: true }).fill(syntheticPassword + '-changed');
    await change.getByRole('button').click();
    await page.getByText('Matrix password changed and other sessions revoked.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Sign out and revoke this session' }).click();
    await page.getByText('Signed out of this Matrix session.', { exact: true }).waitFor();
    console.log('Passed invitation signup, focus, device enrollment, password change and session revocation in the browser.');
  } finally { await browser.close(); }
} finally { await post(upstream + '/_matrix/client/v3/logout', {}, token); }
