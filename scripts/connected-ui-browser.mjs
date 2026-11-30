import assert from 'node:assert/strict';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { createPilotServer } from '../pilot/server.mjs';
import { loadPolicy } from '../pilot/policy.mjs';
import { openStore } from '../pilot/store.mjs';

// The real client loads from an isolated gateway. Authenticated panels use fixture
// visibility only for layout checks; live Matrix behavior is covered by p2-*.mjs.
const policy = loadPolicy({});
const store = openStore(':memory:', policy);
const server = createPilotServer({ store, policy, workshopOrigin: '/workshop' });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), chromiumSandbox: true });
  const context = await browser.newContext({ viewport: { width: 1484, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript({ content: axe.source });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.locator('#signin').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#registration').isVisible(), true);
  assert.equal(await page.locator('#register').isVisible(), false);
  assert.equal(await page.locator('#login [name=device]').isVisible(), false);
  for (const link of await page.locator('header a').all()) assert.equal(await link.getAttribute('href'), '/workshop/');
  await page.locator('#registration>summary').click();
  await page.locator('#register [name=username]').fill('fixture-user');
  await page.locator('#register [name=password]').fill('synthetic-long-password');
  await page.locator('#register [name=confirmation]').fill('mismatched-password');
  await page.locator('#register [name=invitation]').fill('synthetic-invitation');
  await page.locator('#register button').click();
  await page.locator('#status').getByText('The passwords must match.', { exact: true }).waitFor();
  assert.equal(await page.locator('#register [name=confirmation]').evaluate(node => node === document.activeElement), true);
  await page.locator('#registration>summary').click();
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
  await page.evaluate(() => {
    document.querySelector('#signin').hidden = true;
    document.querySelector('#workspace').hidden = false;
  });
  for (const panel of ['messenger', 'vault', 'shares', 'account']) {
    await page.evaluate(id => {
      for (const control of document.querySelectorAll('nav [data-page]')) {
        control.setAttribute('aria-pressed', String(control.dataset.page === id));
        document.getElementById(control.dataset.page).hidden = control.dataset.page !== id;
      }
    }, panel);
    if (panel === 'account') {
      assert.equal(await page.locator('#change-password').isVisible(), false);
      assert.equal(await page.locator('#restore-recovery').isVisible(), false);
    }
    await audit(panel);
    await page.screenshot({ path: join(tmpdir(), `hexfield-connected-${panel}.png`) });
    for (const width of [320, 390, 768, 1484]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator(`#${panel} details`).evaluateAll(details => details.forEach(item => { item.open = true; }));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${panel} at ${width}px`);
    }
  }
  const workshop = await page.context().newPage();
  await workshop.goto('http://127.0.0.1:' + server.address().port + '/workshop/protect');
  await workshop.locator('[data-content=text]').click();
  await workshop.locator('#protect-text').fill('synthetic share connection');
  await workshop.locator('#protect-secret').fill('synthetic share passphrase');
  await workshop.locator('#protect-form button[type=submit]').click();
  await workshop.locator('#protect-result').waitFor();
  assert.equal(await workshop.locator('#connected-sharing').isVisible(), false);
  const opening = workshop.waitForEvent('popup');
  await workshop.locator('#connect-sharing').click();
  const connected = await opening;
  await connected.locator('#signin').waitFor({ state: 'visible' });
  await workshop.locator('#connected-sharing').waitFor();
  assert.equal(await connected.locator('#workshop-unlock').isVisible(), false, 'Sharing does not require opting into data sync');
  await connected.close();
  await workshop.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal(await workshop.locator('#connected-sharing').isVisible(), false);
  await workshop.close();
  assert.deepEqual(errors, []);
  console.log('Passed connected UI checks: sign-in/registration validation, configured links, account disclosures, responsive panels, accessibility and the real cross-window sharing handshake.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await store.close();
}
