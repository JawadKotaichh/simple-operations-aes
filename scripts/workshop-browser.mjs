import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { encryptBlock, parseBlock, serialize, hammingDistance, SBOX } from '../src/aes.js';

const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HEXFIELD_DB: ':memory:' }, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup))?.[1];
  assert.ok(origin);
  browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), chromiumSandbox: true });
  const context = await browser.newContext({ viewport: { width: 1484, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.addInitScript({ content: axe.source });
  page.setDefaultTimeout(10000);
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  const message = '00112233445566778899AABBCCDDEEFF';
  const key = '000102030405060708090A0B0C0D0E0F';
  const expected = encryptBlock(parseBlock(message), parseBlock(key));
  const submit = page.locator('#form button[type=submit]');
  const hex = selector => page.locator(selector).textContent();
  const goto = route => page.goto(origin + route);

  for (const route of ['/', '/lab', '/academy', '/playground', '/protect', '/saved', '/keys', '/help']) {
    await goto(route);
    assert.deepEqual(await page.locator('[data-page]:visible').evaluateAll(nodes => [...new Set(nodes.map(node => node.dataset.page))]), [route]);
  }
  await page.locator('#theme-toggle').click();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  const other = await context.newPage();
  await other.goto(origin + '/lab');
  await page.locator('#theme-toggle').click();
  await other.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await other.close();
  await goto('/lab');
  assert.equal(await hex('#ciphertext'), serialize(expected.ciphertext));
  if (!process.env.HEXFIELD_SKIP_SCREENSHOTS) {
    await mkdir('docs/releases/screenshots', { recursive: true });
    await page.locator('#results').screenshot({ path: 'docs/releases/screenshots/p0-desktop.png' });
  }
  assert.equal(await page.locator('#lab-mode option').count(), 2);
  await page.locator('#message').fill('invalid');
  await submit.click();
  assert.equal(await page.locator('#message').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#message').evaluate(node => node === document.activeElement), true);
  assert.equal(await hex('#ciphertext'), serialize(expected.ciphertext));
  await page.locator('#reset-reference').click();
  await page.getByLabel('Message format').selectOption('ascii');
  await page.getByLabel('Key format').selectOption('ascii');
  await page.locator('#message-ascii').fill('Hello from Lab! ');
  await page.locator('#key-ascii').fill('Sample key 12345');
  await submit.click();
  assert.equal(await hex('#ciphertext'), serialize(encryptBlock(new TextEncoder().encode('Hello from Lab! '), new TextEncoder().encode('Sample key 12345')).ciphertext));
  await page.locator('#reset-reference').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let round = 0; round <= 10; round++) {
    await page.locator('#round-buttons button').nth(round).click();
    for (const [stage, state] of Object.entries(expected.rounds[round].stages)) {
      await page.locator('#stage-select').selectOption(stage);
      assert.equal(await hex('#round-hex'), serialize(state), `Round ${round} ${stage}`);
      assert.equal(await page.locator('#operation-input td').count(), 16);
      assert.equal(await page.locator('#round-matrix td').count(), 16);
    }
    await page.locator('#key-buttons button').nth(round).click();
    assert.equal(await hex('#key-hex'), serialize(expected.keys[round]), `K${round}`);
  }
  assert.equal(await page.locator('#stage-select option[value=mixColumns]').count(), 0);
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#play-reset').click();
  const path = expected.rounds.flatMap((round, index) => [
    { round: index, stage: 'input', state: index === 0 ? message : serialize(expected.rounds[index - 1].state) },
    ...Object.entries(round.stages).map(([stage, state]) => ({ round: index, stage, state: serialize(state) })),
  ]);
  const playback = await page.evaluate(count => {
    const sample = () => ({ round: Number(document.querySelector('#round-buttons [aria-pressed=true]').textContent), stage: document.querySelector('#stage-select').value, state: document.querySelector('#round-hex').textContent });
    const forward = [sample()];
    for (let index = 1; index < count; index++) { document.querySelector('#play-forward').click(); forward.push(sample()); }
    const backward = [];
    for (let index = 1; index < count; index++) { document.querySelector('#play-back').click(); backward.push(sample()); }
    return { forward, backward };
  }, path.length);
  assert.deepEqual(playback.forward, path);
  assert.deepEqual(playback.backward, path.slice(0, -1).reverse());
  await page.locator('#play-toggle').click();
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor();
  await page.locator('#round-next').click();
  assert.equal(await page.locator('#play-toggle').getAttribute('aria-pressed'), 'false');
  await page.locator('#stage-select').selectOption('shiftRows');
  assert.equal(await page.locator('#byte-motion').evaluate(node => node.getAnimations({ subtree: true }).length), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#replay-operation').click();
  assert.ok(await page.locator('#byte-motion').evaluate(node => node.children.length) > 0, 'ShiftRows moves byte tiles');
  await page.locator('#key-play').click();
  await page.getByRole('button', { name: 'Pause key expansion', exact: true }).waitFor();
  await page.locator('#key-play').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#round-matrix button').first().press('ArrowRight');
  assert.equal(await page.locator('#round-matrix button[aria-pressed=true]').count(), 1);
  await page.locator('.lab-inspection>summary').click();
  await page.locator('#stage-select').selectOption('subBytes');
  await page.locator('#sbox-reference>summary').click();
  assert.equal(await page.locator('#sbox-grid td').count(), 256);
  const labState = await hex('#round-hex');
  await page.locator('#lab-try-concept').click();
  assert.equal(new URL(page.url()).pathname, '/academy');
  assert.equal(await hex('#lesson-title'), 'SubBytes');
  await page.locator('#lesson-return-lab').click();
  assert.equal(await hex('#round-hex'), labState);

  await page.locator('#lab-decrypt').click();
  assert.equal(await page.locator('#decrypt-ciphertext').inputValue(), serialize(expected.ciphertext));
  assert.equal(await hex('#lab-output-label'), 'Plaintext');
  assert.equal(await hex('#ciphertext'), message);
  assert.deepEqual(await page.locator('#round-buttons button').allTextContents(), Array.from({ length: 11 }, (_, i) => String(10 - i)));
  assert.equal(await hex('#active-round-key'), serialize(expected.keys[10]));
  assert.equal(await page.locator('#round-prev').isDisabled(), true);
  await page.locator('#round-next').click();
  assert.equal(await hex('#round-label'), 'Round 9');
  await page.locator('#play-reset').click();
  const inversePath = [];
  let inverseInput = expected.ciphertext;
  for (let round = 10; round >= 0; round--) {
    const stages = expected.rounds[round].stages;
    const steps = round === 0 ? [['addRoundKey', parseBlock(message)]] : [
      ['addRoundKey', stages.mixColumns ?? stages.shiftRows],
      ...(round === 10 ? [] : [['invMixColumns', stages.shiftRows]]),
      ['invShiftRows', stages.subBytes],
      ['invSubBytes', expected.rounds[round - 1].state],
    ];
    inversePath.push({ round, stage: 'input', input: serialize(inverseInput), output: serialize(inverseInput) });
    for (const [stage, output] of steps) {
      inversePath.push({ round, stage, input: serialize(inverseInput), output: serialize(output) });
      inverseInput = output;
    }
  }
  const inversePlayback = await page.evaluate(count => {
    const sample = () => {
      const inputCells = [...document.querySelectorAll('#operation-input td')];
      inputCells.sort((a, b) => Number(a.dataset.byteIndex) - Number(b.dataset.byteIndex));
      return {
        round: Number(document.querySelector('#round-buttons [aria-pressed=true]').textContent),
        stage: document.querySelector('#stage-select').value,
        input: inputCells.map(cell => cell.textContent).join(''),
        output: document.querySelector('#round-hex').textContent,
      };
    };
    const forward = [sample()];
    for (let i = 1; i < count; i++) { document.querySelector('#play-forward').click(); forward.push(sample()); }
    const backward = [];
    for (let i = 1; i < count; i++) { document.querySelector('#play-back').click(); backward.push(sample()); }
    return { forward, backward };
  }, inversePath.length);
  assert.deepEqual(inversePlayback.forward, inversePath);
  assert.deepEqual(inversePlayback.backward, inversePath.slice(0, -1).reverse());
  await page.locator('#stage-select').selectOption('invShiftRows');
  await page.locator('#round-matrix td[data-byte-index="1"] button').click();
  assert.deepEqual(await page.locator('#operation-input td.source-byte').evaluateAll(cells => cells.map(cell => cell.dataset.byteIndex)), ['13']);
  assert.equal(await page.locator('#byte-motion').evaluate(node => node.children.length), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#replay-operation').click();
  assert.equal(await page.locator('#byte-motion .moving-byte').count(), 16);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#stage-select').selectOption('invSubBytes');
  if (!await page.locator('.lab-inspection').evaluate(details => details.open)) {
    await page.locator('.lab-inspection>summary').click();
  }
  if (!await page.locator('#sbox-reference').evaluate(details => details.open)) await page.locator('#sbox-reference>summary').click();
  assert.match(await hex('#sbox-reference>summary'), /Inverse S-box/);
  assert.equal(await hex('#sbox-grid td[aria-current=true]'), expected.rounds[9].state[1].toString(16).padStart(2, '0').toUpperCase());
  await page.locator('#round-next').click();
  await page.locator('#stage-select').selectOption('invMixColumns');
  assert.equal(await page.locator('#operation-input td.source-byte').count(), 4);
  await page.locator('#decrypt-ciphertext').fill('too short');
  await submit.click();
  assert.equal(await page.locator('#decrypt-ciphertext').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#results').getAttribute('data-stale'), 'true');
  await page.locator('#decrypt-ciphertext').fill('66e94bd4ef8a2c3b884cfa59ca342b2e');
  await page.locator('#key').fill('0'.repeat(32));
  await submit.click();
  assert.equal(await hex('#ciphertext'), '0'.repeat(32));
  const outputFormat = page.locator('#lab-output-format');
  await outputFormat.selectOption('ascii');
  assert.equal(await hex('#ciphertext'), '\\x00'.repeat(16));
  assert.equal(await hex('#round-label'), 'Round 10');
  const asciiPlaintext = ' <>&\\ Hello AES ';
  const encryptedAscii = encryptBlock(parseBlock(Buffer.from(asciiPlaintext, 'ascii').toString('hex')), parseBlock('0'.repeat(32)));
  await page.locator('#decrypt-ciphertext').fill(serialize(encryptedAscii.ciphertext));
  await submit.click();
  assert.equal(await hex('#ciphertext'), ' <>&\\\\ Hello AES ');
  await outputFormat.selectOption('hex');
  assert.equal(await hex('#ciphertext'), Buffer.from(asciiPlaintext, 'ascii').toString('hex').toUpperCase());
  const printableCiphertext = '0123 ABCD ef789!';
  await page.locator('#decrypt-ciphertext').fill(Buffer.from(printableCiphertext, 'ascii').toString('hex'));
  await submit.click();
  const fromHex = await hex('#ciphertext');
  const ciphertextFormat = page.locator('#decrypt-ciphertext-format');
  await ciphertextFormat.selectOption('ascii');
  const asciiCiphertext = page.locator('#decrypt-ciphertext-ascii');
  await asciiCiphertext.fill(printableCiphertext.slice(1));
  await submit.click();
  assert.equal(await asciiCiphertext.getAttribute('aria-invalid'), 'true');
  await asciiCiphertext.fill(printableCiphertext);
  assert.match(await hex('#decrypt-ciphertext-ascii-preview'), /^16 \/ 16 bytes · 30 31 32 33 20/);
  await submit.click();
  assert.equal(await hex('#ciphertext'), fromHex);
  await page.locator('#reset-reference').click();
  assert.equal(await ciphertextFormat.inputValue(), 'hex');
  assert.equal(await hex('#ciphertext'), message);
  await page.locator('#lab-encrypt').click();
  assert.equal(await hex('#ciphertext'), serialize(expected.ciphertext));

  await goto('/academy');
  await page.locator('#lesson-list button').first().click();
  assert.equal(await page.locator('#lesson-stages button').count(), 0);
  assert.equal(await page.locator('#lesson-body').isVisible(), true);
  await page.locator('#lesson-next').click();
  assert.equal(await page.locator('#lesson-watch').isVisible(), true);
  await page.locator('#lesson-next').click();
  assert.equal(await page.locator('#practice-form').isVisible(), true);
  await page.locator('#practice-answer').fill('EE');
  await page.locator('#practice-form button[type=submit]').click();
  assert.match(await hex('#practice-result'), /Correct/);
  await page.locator('#lesson-next').click();
  assert.equal(await page.locator('#lesson-review').isVisible(), true);
  await page.locator('#lesson-previous').click();
  assert.equal(await page.locator('#practice-answer').inputValue(), 'EE');
  await page.reload();
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('hexfield-learning-v1')).practiced.includes(0)));
  await page.locator('#lesson-list [data-lesson-index="3"]').click();
  await page.locator('#lesson-next').click();
  await page.locator('#lesson-next').click();
  await page.locator('#practice-answer').fill(SBOX[0x53].toString(16));
  await page.locator('#practice-form button[type=submit]').click();
  assert.match(await hex('#practice-result'), /Correct/);
  const answers = ['EE', 'D6AA74FD', 'ED', '55', '8E', '89', 'MixColumns', '89', 'yes', 'after'];
  for (let index = 0; index < answers.length; index++) {
    const visible = page.locator('#challenge-questions>div:visible input');
    assert.equal(await visible.count(), 1);
    await visible.fill(answers[index]);
    if (index < answers.length - 1) await page.locator('#challenge-next').click();
  }
  await page.locator('#challenge-previous').click();
  assert.equal(await page.locator('#challenge-questions>div:visible input').inputValue(), 'yes');
  await page.locator('#challenge-next').click();
  await page.locator('#score-challenge').click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hexfield-learning-v1')).challengeBest), 10);

  await page.locator('#lesson-list [data-lesson-index="8"]').click();
  await page.locator('#lesson-next').click();
  await page.locator('#inverse-step').selectOption({ index: 1 });
  await page.locator('#lesson-lab').click();
  assert.equal(new URL(page.url()).pathname, '/lab');
  assert.equal(await page.locator('#lab-decrypt').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#stage-select').inputValue(), 'invShiftRows');
  await page.locator('header nav').getByRole('link', { name: 'Playground' }).click();
  assert.equal(await page.locator('.recipe-drawer,.reference-drawer').count(), 0);
  assert.equal(await page.locator('[data-mode]').count(), 2);
  await page.locator('#flip-target').selectOption('message');
  await page.locator('#flip-index').fill('0');
  await page.locator('#flip-bit').click();
  const changed = encryptBlock(parseBlock(await page.locator('#msg-b').inputValue()), parseBlock(key));
  assert.equal(hammingDistance(parseBlock(await page.locator('#msg-a').inputValue()), parseBlock(await page.locator('#msg-b').inputValue())), 1);
  assert.match(await hex('#final-distance'), new RegExp(String(hammingDistance(expected.ciphertext, changed.ciphertext))));
  await page.locator('.export-drawer>summary').click();
  const [report] = await Promise.all([page.waitForEvent('download'), page.locator('#export-report').click()]);
  const text = await readFile(await report.path(), 'utf8');
  assert.ok(!text.includes(message) && !text.includes(key), 'Default export excludes plaintext and keys');
  await page.locator('[data-mode=single]').click();
  await page.locator('#compare-form button[type=submit]').click();
  assert.equal(await hex('#single-ciphertext'), serialize(expected.ciphertext));
  await page.locator('#inspect-single').click();
  assert.equal(new URL(page.url()).pathname, '/lab');
  assert.equal(await page.locator('#lab-encrypt').getAttribute('aria-pressed'), 'true');

  for (const width of [320, 390, 768, 1050, 1484]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/', '/lab', '/academy', '/playground', '/help']) {
      await goto(route);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${route} at ${width}px`);
      if (width === 390 && route === '/lab' && !process.env.HEXFIELD_SKIP_SCREENSHOTS) {
        await page.screenshot({ path: 'docs/releases/screenshots/p0-mobile.png' });
      }
      if (route === '/lab') {
        await page.locator('#lab-decrypt').click();
        await page.locator('#lab-output-format').selectOption('ascii');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `Decrypt at ${width}px`);
      }
    }
  }
  for (const theme of ['dark', 'light']) for (const route of ['/', '/lab', '/academy', '/playground', '/help']) {
    await goto(route);
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    const result = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
    assert.deepEqual(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), [], `${theme} ${route}`);
    if (route === '/lab') {
      await page.locator('#lab-decrypt').click();
      const inverseAudit = await page.evaluate(() => window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
      assert.deepEqual(inverseAudit.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), [], `${theme} Decrypt`);
    }
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await goto('/academy/');
  await page.locator('#academy.active-page').waitFor();
  await goto('/lab');
  await page.locator('#message').fill('0'.repeat(32));
  await page.locator('#key').fill('0'.repeat(32));
  await submit.click();
  assert.equal(await hex('#ciphertext'), '66E94BD4EF8A2C3B884CFA59CA342B2E');
  await page.locator('#lab-decrypt').click();
  assert.equal(await hex('#ciphertext'), '0'.repeat(32));
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log('Passed Workshop browser checks: AES encryption and decryption stages, playback, spatial motion, keys, guided Academy, mastery, comparison, exports, responsive layout, accessibility and offline use.');
} finally {
  await browser?.close();
  if (server.exitCode === null) { const stopped = once(server, 'exit'); server.kill(); await stopped; }
}
