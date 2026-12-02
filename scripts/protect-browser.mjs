import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { buildPackage, openPackage } from '../src/aesx-draft.js';

const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HEXFIELD_DB: ':memory:' }, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup))?.[1];
  assert.ok(origin, 'Local server must start');
  browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), chromiumSandbox: true });
  const context = await browser.newContext({ viewport: { width: 1484, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.addInitScript({ content: axe.source });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const source = Buffer.from('HEXFIELD round trip\n\x00\x01\xff', 'latin1');
  const password = 'synthetic browser test passphrase';
  const submit = page.locator('#protect-form button[type=submit]');
  const openSubmit = page.locator('#receive-form button[type=submit]');
  const completed = () => page.locator('#protect-result').waitFor({ state: 'visible' });
  const downloadFrom = async locator => {
    const [download] = await Promise.all([page.waitForEvent('download'), locator.click()]);
    return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
  };

  await page.goto(origin + '/protect');
  assert.equal(await page.locator('#protect-access').inputValue(), 'password');
  assert.deepEqual(await page.locator('#protect-access option').allTextContents(), ['Password', 'Generated key']);
  assert.equal(await page.locator('#protect-advanced, #vault-save, #keys').count(), 0);
  assert.equal(await page.locator('#receive').isVisible(), false);
  assert.equal(await page.locator('#package-link').isVisible(), false);
  await page.locator('#encrypt-tab').press('ArrowRight');
  assert.equal(await page.locator('#open-tab').getAttribute('aria-selected'), 'true');
  await page.locator('#open-tab').press('Home');
  assert.equal(await page.locator('#encrypt-tab').getAttribute('aria-selected'), 'true');
  await page.locator('#protect-files').setInputFiles({ name: 'round-trip.bin', mimeType: 'application/octet-stream', buffer: source });
  await page.locator('#protect-secret').fill(password);
  await submit.click();
  await completed();
  const encrypted = await downloadFrom(page.locator('#package-download'));
  assert.equal(encrypted.name, 'round-trip.bin.aesx');
  assert.equal(await page.locator('#generated-key').isVisible(), false);
  assert.equal(await page.getByRole('link', { name: 'Saved files', exact: true }).count(), 0);
  await page.locator('#open-tab').click();
  assert.equal(new URL(page.url()).hash, '#receive');
  await page.locator('#receive-file').setInputFiles({ name: encrypted.name, mimeType: 'application/octet-stream', buffer: encrypted.bytes });
  await page.locator('#receive-secret').fill('wrong passphrase');
  await openSubmit.click();
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0);
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.locator('#receive-files li').waitFor();
  const restored = await downloadFrom(page.getByRole('button', { name: 'Download round-trip.bin', exact: true }));
  assert.deepEqual(restored.bytes, source);

  const fields = encrypted.bytes.toString().split('.');
  fields[3] = (fields[3][0] === 'A' ? 'B' : 'A') + fields[3].slice(1);
  await page.locator('#receive-file').setInputFiles({ name: 'tampered.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(fields.join('.')) });
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0, 'Modified ciphertext must not reveal contents');

  const textMessage = '<img src=x onerror="window.previewExecuted=true">';
  const legacyText = await buildPackage([{ name: 'message.txt', type: 'text', bytes: new TextEncoder().encode(textMessage) }],
    { mode: 'password', secret: password });
  await page.locator('#receive-file').setInputFiles({ name: 'legacy-text.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(legacyText) });
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.getByRole('button', { name: 'Show text preview for message.txt', exact: true }).click();
  await page.locator('#receive-preview-0').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#receive-preview-0').textContent(), textMessage);
  assert.equal(await page.locator('#receive-preview-0 img').count(), 0);
  assert.equal(await page.evaluate(() => window.previewExecuted), undefined);

  await page.evaluate(() => {
    const derive = crypto.subtle.deriveBits;
    crypto.subtle.deriveBits = async function (...args) {
      const result = await derive.apply(this, args);
      await new Promise(resolve => { window.finishDecrypt = resolve; });
      return result;
    };
  });
  await openSubmit.click();
  await page.waitForFunction(() => typeof window.finishDecrypt === 'function');
  await page.locator('#cancel-receive').click();
  await page.evaluate(() => { window.finishDecrypt(); delete crypto.subtle.deriveBits; });
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0, 'Cancellation during authentication discards plaintext');

  await page.locator('#encrypt-tab').click();
  await page.locator('#protect-secret').fill(password);
  await page.evaluate(() => {
    const derive = crypto.subtle.deriveBits;
    crypto.subtle.deriveBits = async function (...args) {
      const result = await derive.apply(this, args);
      await new Promise(resolve => { window.finishDerive = resolve; });
      return result;
    };
  });
  await submit.click();
  await page.waitForFunction(() => typeof window.finishDerive === 'function');
  await page.locator('#cancel-encrypt').click();
  await page.evaluate(() => { window.finishDerive(); delete crypto.subtle.deriveBits; });
  await page.waitForFunction(() => !document.querySelector('#protect-form [type=submit]').disabled);
  assert.equal(await page.locator('#protect-result').isVisible(), false, 'Cancelled encryption cannot publish a result');

  await page.locator('#encrypt-tab').click();
  await page.locator('#protect-access').selectOption('generated');
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  assert.equal(await page.locator('#protect-secret-label').isVisible(), false);
  await submit.click();
  await completed();
  const key = await page.locator('#generated-secret').textContent();
  assert.match(key, /^[0-9A-F]{32}$/i);
  const generated = await downloadFrom(page.locator('#package-download'));
  assert.deepEqual(Buffer.from((await openPackage(generated.bytes.toString(), key))[0].bytes), source);
  await page.locator('#protect-form button[type=reset]').click();
  assert.equal(await page.locator('#protect-access').inputValue(), 'password');
  assert.equal(await page.locator('#protect-result').isVisible(), false);

  for (const [route, expected] of [['/protect#receive', '/protect'], ['/saved', '/saved'], ['/keys', '/keys']]) {
    await page.goto(origin + route);
    await page.waitForURL(url => url.pathname === expected);
    assert.equal(new URL(page.url()).pathname, expected);
    if (route === '/protect#receive') assert.equal(await page.locator('#receive').isVisible(), true);
    if (route === '/keys' || route === '/saved') assert.equal(await page.locator('#encrypt-panel').isVisible(), true);
  }
  await page.goto(origin + '/playground');
  assert.equal(await page.locator('.recipe-drawer,.reference-drawer').count(), 0);
  await page.locator('#flip-bit').click();
  assert.equal(await page.locator('#comparison').isVisible(), true);
  await page.locator('[data-mode=single]').click();
  await page.locator('#compare-form button[type=submit]').click();
  assert.equal(await page.locator('#single-run').isVisible(), true);

  for (const width of [320, 390, 768, 1050, 1484]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/protect', '/protect#receive', '/saved', '/keys', '/playground']) {
      await page.goto(origin + route);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No overflow: ${width}px ${route}`);
    }
  }
  await page.setViewportSize({ width: 1484, height: 900 });
  for (const theme of ['dark', 'light']) for (const route of ['/protect', '/protect#receive', '/saved', '/keys']) {
    await page.goto(origin + route);
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    const result = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
    assert.deepEqual(result.violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) })), [], `${theme} ${route}`);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  for (const route of ['/saved', '/keys', '/protect#receive']) {
    await page.goto(origin + route);
    const section = route.startsWith('/protect') ? '#receive' : '#protect';
    await page.locator(section).waitFor({ state: 'visible' });
  }
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  console.log('Passed Encrypt/Open browser checks: files, text, passwords, keys, tampering, navigation, responsive layouts and accessibility.');
} finally {
  await browser?.close();
  if (server.exitCode === null) { const stopped = once(server, 'exit'); server.kill(); await stopped; }
}
