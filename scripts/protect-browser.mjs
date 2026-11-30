import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { openPackage } from '../src/aesx-draft.js';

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
  assert.equal(await page.locator('#protect-kind').inputValue(), 'files');
  assert.equal(await page.locator('#protect-access').inputValue(), 'password');
  assert.equal(await page.locator('#protect-advanced').getAttribute('open'), null);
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
  await page.locator('.save-file-options>summary').click();
  await page.locator('#vault-label').fill('Saved fixture');
  assert.equal(await page.locator('#protect-result').isVisible(), true, 'Naming a result must not discard it');
  await page.locator('#vault-save').click();
  await page.locator('#save-file-status').getByText('Saved ✓', { exact: true }).waitFor();

  await page.getByRole('link', { name: 'View saved files' }).click();
  assert.equal(new URL(page.url()).pathname, '/saved');
  await page.getByRole('button', { name: 'Rename Saved fixture', exact: true }).click();
  await page.getByLabel('New package label', { exact: true }).fill('Renamed fixture');
  await page.getByRole('button', { name: 'Save label', exact: true }).click();
  await page.getByRole('button', { name: 'Open Renamed fixture', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#receive');
  assert.equal(await page.locator('#receive').isVisible(), true);
  await page.locator('#receive-secret').fill('wrong passphrase');
  await openSubmit.click();
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0);
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.locator('#receive-files li').waitFor();
  const restored = await downloadFrom(page.getByRole('button', { name: 'Download round-trip.bin', exact: true }));
  assert.deepEqual(restored.bytes, source);

  const other = await context.newPage();
  await other.goto(origin + '/help');
  await other.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('packages', 'readwrite');
      tx.objectStore('packages').clear();
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  await other.close();
  await openSubmit.click();
  await page.locator('#receive-status').getByText(/removed from the Vault/).waitFor();
  assert.equal(await page.locator('#receive-files li').count(), 0, 'Removed saved packages cannot be reopened in a stale tab');

  const fields = encrypted.bytes.toString().split('.');
  fields[3] = (fields[3][0] === 'A' ? 'B' : 'A') + fields[3].slice(1);
  await page.locator('#receive-file').setInputFiles({ name: 'tampered.aesx', mimeType: 'application/octet-stream', buffer: Buffer.from(fields.join('.')) });
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0, 'Modified ciphertext must not reveal contents');

  await page.locator('#encrypt-tab').click();
  await page.locator('[data-content=text]').click();
  const textMessage = '<img src=x onerror="window.previewExecuted=true">';
  await page.locator('#protect-text').fill(textMessage);
  await submit.click();
  await completed();
  const textPackage = await downloadFrom(page.locator('#package-download'));
  await page.locator('#open-tab').click();
  await page.locator('#receive-file').setInputFiles({ name: textPackage.name, mimeType: 'application/octet-stream', buffer: textPackage.bytes });
  await page.locator('#receive-secret').fill(password);
  await openSubmit.click();
  await page.getByRole('button', { name: 'Show text preview for message.txt', exact: true }).click();
  await page.locator('#receive-preview-0').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#receive-preview-0').textContent(), textMessage);
  assert.equal(await page.locator('#receive-preview-0 img').count(), 0);
  assert.equal(await page.evaluate(() => window.previewExecuted), undefined);

  await page.evaluate(() => {
    const decrypt = crypto.subtle.decrypt;
    crypto.subtle.decrypt = async function (...args) {
      const result = await decrypt.apply(this, args);
      await new Promise(resolve => { window.finishDecrypt = resolve; });
      return result;
    };
  });
  await openSubmit.click();
  await page.waitForFunction(() => typeof window.finishDecrypt === 'function');
  await page.locator('#cancel-receive').click();
  await page.evaluate(() => { window.finishDecrypt(); delete crypto.subtle.decrypt; });
  await page.waitForFunction(() => !document.querySelector('#receive-form [type=submit]').disabled);
  assert.equal(await page.locator('#receive-files li').count(), 0, 'Cancellation during authentication discards plaintext');

  await page.locator('#encrypt-tab').click();
  await page.evaluate(() => {
    const derive = crypto.subtle.deriveKey;
    crypto.subtle.deriveKey = async function (...args) {
      const result = await derive.apply(this, args);
      await new Promise(resolve => { window.finishDerive = resolve; });
      return result;
    };
  });
  await submit.click();
  await page.waitForFunction(() => typeof window.finishDerive === 'function');
  await page.locator('#cancel-encrypt').click();
  await page.evaluate(() => { window.finishDerive(); delete crypto.subtle.deriveKey; });
  await page.waitForFunction(() => !document.querySelector('#protect-form [type=submit]').disabled);
  assert.equal(await page.locator('#protect-result').isVisible(), false, 'Cancelled encryption cannot publish a result');

  await page.locator('#encrypt-tab').click();
  await page.locator('#protect-advanced>summary').click();
  await page.locator('#protect-access').selectOption('generated');
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  assert.equal(await page.locator('#protect-secret-label').isVisible(), false);
  await submit.click();
  await completed();
  await page.locator('#generated-key>summary').click();
  assert.match(await page.locator('#generated-secret').textContent(), /^[0-9A-F]{32}$/i);
  await page.locator('#protect-form button[type=reset]').click();
  assert.equal(await page.locator('#protect-access').inputValue(), 'password');
  assert.equal(await page.locator('#protect-result').isVisible(), false);

  await page.locator('#protect-files').setInputFiles([
    { name: 'first.txt', mimeType: 'text/plain', buffer: Buffer.from('first') },
    { name: 'second.txt', mimeType: 'text/plain', buffer: Buffer.from('second') },
  ]);
  await page.locator('#protect-secret').fill(password);
  await page.locator('#protect-advanced>summary').click();
  await page.locator('#protect-batch').selectOption('separate');
  await submit.click();
  await completed();
  assert.equal(await page.locator('#package-choice option').count(), 2);
  await page.locator('#package-choice').selectOption('1');
  const secondFile = await downloadFrom(page.locator('#package-download'));
  assert.equal(secondFile.name, 'second.txt.aesx');
  const [second] = await openPackage(secondFile.bytes.toString(), password);
  assert.equal(Buffer.from(second.bytes).toString(), 'second');

  await page.getByRole('navigation', { name: 'File tools', exact: true }).getByRole('link', { name: 'Keys', exact: true }).click();
  await page.locator('#make-local-key').click();
  await page.locator('#local-key-reveal>summary').click();
  const localKey = await page.locator('#local-key-value').textContent();
  await page.locator('#protected-key-form').evaluate(form => { form.closest('details').open = true; });
  await page.locator('#protected-key-label').fill('Test key');
  await page.locator('#protected-key-password').fill(password);
  await page.locator('#protected-key-form button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#protected-key-list option')?.textContent.includes('Test key'));
  await page.locator('#clear-local-key').click();
  await page.locator('#protected-key-unlock').fill(password);
  await page.locator('#unlock-protected-key').click();
  await page.waitForFunction(() => !document.querySelector('#local-key-reveal').hidden);
  await page.locator('#local-key-reveal>summary').click();
  assert.equal(await page.locator('#local-key-value').textContent(), localKey);
  await page.locator('#use-local-key').click();
  assert.equal(new URL(page.url()).pathname, '/protect');
  assert.equal(await page.locator('#protect-secret').inputValue(), localKey);
  assert.equal(await page.locator('#protect-access').inputValue(), 'key');
  await page.locator('[data-content=text]').click();
  await page.locator('#protect-text').fill('Using a reusable key');
  await submit.click();
  await completed();

  for (const [route, expected] of [['/protect#receive', '/protect'], ['/protect#vault', '/saved'], ['/protect#key-center', '/keys']]) {
    await page.goto(origin + route);
    await page.waitForURL(url => url.pathname === expected);
    assert.equal(new URL(page.url()).pathname, expected);
    if (expected === '/protect') assert.equal(await page.locator('#receive').isVisible(), true);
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
    const section = route.startsWith('/saved') ? '#saved' : route.startsWith('/keys') ? '#keys' : '#receive';
    await page.locator(section).waitFor({ state: 'visible' });
  }
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  console.log('Passed Encrypt/Open browser checks: files, text, passwords, keys, saved files, tampering, navigation, responsive layouts and accessibility.');
} finally {
  await browser?.close();
  if (server.exitCode === null) { const stopped = once(server, 'exit'); server.kill(); await stopped; }
}
