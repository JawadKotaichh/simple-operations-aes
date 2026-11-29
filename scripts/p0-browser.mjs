import assert from 'node:assert/strict';
import { createCipheriv } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { totalmem } from 'node:os';
import axe from 'axe-core';
import { buildPackage, openPackage } from '../src/aesx-draft.js';
import { encryptBlock, expandKey, parseBlock, serialize, stateMatrix, SBOX, mixColumns } from '../src/aes.js';

const external = process.env.HEXFIELD_PLAYWRIGHT_MODULE;
const { chromium } = await import(external ? pathToFileURL(external).href : 'playwright');
const heapLimitMiB = process.env.HEXFIELD_V8_HEAP_MIB;
assert.ok(!heapLimitMiB || /^\d+$/.test(heapLimitMiB), 'HEXFIELD_V8_HEAP_MIB must be an integer.');
const browser = await chromium.launch({
  channel: process.env.HEXFIELD_BROWSER_CHANNEL || undefined,
  chromiumSandbox: true,
  args: heapLimitMiB ? [`--js-flags=--max-old-space-size=${heapLimitMiB}`] : [],
});
const port = process.env.HEXFIELD_TEST_PORT || '0';
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });

try {
  const startup = await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) }),
    once(server, 'exit').then(([code]) => { throw new Error('Server exited with code ' + code); }),
  ]);
  const announced = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup[0]));
  assert.ok(announced, 'Server must announce the loopback URL');
  const origin = announced[1];
  const routedContext = await browser.newContext();
  const routedPage = await routedContext.newPage();
  for (const [path, title] of [['/', 'HEXFIELD'], ['/lab', 'AES Lab'], ['/academy', 'Academy'], ['/playground', 'Playground'], ['/protect', 'Encrypt & Open'], ['/help', 'Help']]) {
    await routedPage.goto(origin + path);
    await routedPage.locator(`[data-page="${path}"].active-page`).first().waitFor();
    assert.deepEqual(await routedPage.locator('[data-page]:visible').evaluateAll(elements => [...new Set(elements.map(element => element.dataset.page))]), [path]);
    assert.ok((await routedPage.title()).startsWith(title));
  }
  const themeButton = routedPage.locator('#theme-toggle');
  await themeButton.press('Enter');
  assert.equal(await themeButton.getAttribute('aria-label'), 'Switch to dark theme');
  await routedPage.reload();
  assert.equal(await routedPage.locator('html').getAttribute('data-theme'), 'light');
  await themeButton.click();
  assert.equal(await routedPage.locator('html').getAttribute('data-theme'), 'dark');
  const searchButton = routedPage.getByRole('button', { name: 'Search', exact: true });
  const search = routedPage.getByRole('dialog', { name: 'Search HEXFIELD' });
  const query = search.getByRole('searchbox', { name: 'Search tools and concepts' });
  await searchButton.click();
  assert.equal(await query.evaluate(element => element === document.activeElement), true);
  await query.fill('no such tool');
  assert.match(await search.getByRole('status').innerText(), /No results/);
  await search.getByRole('button', { name: 'Close search' }).click();
  assert.equal(await search.isHidden(), true);
  assert.equal(await searchButton.evaluate(element => element === document.activeElement), true);
  await routedPage.keyboard.press('Control+k');
  assert.equal(await query.inputValue(), '');
  await query.fill('Lab');
  await query.press('Escape');
  assert.equal(await search.isHidden(), true);
  assert.equal(await searchButton.evaluate(element => element === document.activeElement), true);
  await searchButton.click();
  await query.fill('file encrypt');
  await query.press('ArrowDown');
  assert.equal(await search.getByRole('link', { name: 'Encrypt & Open', exact: true }).evaluate(element => element === document.activeElement), true);
  await routedPage.keyboard.press('ArrowUp');
  assert.equal(await query.evaluate(element => element === document.activeElement), true);
  await query.press('Enter');
  assert.equal(new URL(routedPage.url()).pathname, '/protect');
  assert.equal(await routedPage.locator('#protect').evaluate(element => element === document.activeElement), true);
  await routedPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Lab', exact: true }).click();
  assert.equal(new URL(routedPage.url()).pathname, '/lab');
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1920]) {
    await routedPage.setViewportSize({ width, height: 900 });
    const layout = await routedPage.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return {
        viewport: innerWidth,
        document: document.documentElement.scrollWidth,
        matrix: document.querySelector('#round-matrix table').getBoundingClientRect().width,
        cells: document.querySelectorAll('#round-matrix td').length,
      };
    });
    assert.ok(layout.document <= layout.viewport, `Horizontal Lab overflow at ${width}px (${layout.document}px)`);
    assert.ok(layout.matrix <= layout.viewport, `State matrix overflows at ${width}px`);
    assert.equal(layout.cells, 16);
  }
  await routedPage.locator('#message').fill('01'.repeat(16));
  await routedPage.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  assert.equal(await routedPage.getByText('Independent verification', { exact: true }).count(), 0);
  assert.equal(await routedPage.getByRole('button', { name: /^Export/ }).count(), 0);
  await routedPage.locator('#round-next').click();
  await routedPage.locator('#stage-select').selectOption('subBytes');
  const previousState = await routedPage.locator('#round-hex').textContent();
  await routedPage.getByRole('link', { name: 'Try this concept in Academy' }).click();
  assert.equal(new URL(routedPage.url()).pathname, '/academy');
  assert.equal(await routedPage.locator('#showcase').isHidden(), true);
  assert.equal(await routedPage.locator('#lesson-title').textContent(), 'SubBytes');
  await routedPage.goBack();
  assert.equal(new URL(routedPage.url()).pathname, '/lab');
  await routedPage.goForward();
  await routedPage.getByRole('link', { name: 'Return to previous Lab view' }).click();
  assert.equal(await routedPage.locator('#round-hex').textContent(), previousState);
  assert.equal(await routedPage.locator('#round-label').evaluate(element => element === document.activeElement), true);
  await routedPage.goto(origin + '/#vault');
  await routedPage.waitForURL('**/protect#vault');
  assert.equal(await routedPage.locator('#vault').isVisible(), true);
  await routedPage.setViewportSize({ width: 390, height: 844 });
  const routedMobileNav = routedPage.getByRole('navigation', { name: 'Mobile navigation' });
  await routedMobileNav.locator('summary').press('Enter');
  await routedMobileNav.getByRole('link', { name: 'Help' }).press('Enter');
  assert.equal(new URL(routedPage.url()).pathname, '/help');
  assert.equal(await routedPage.locator('#about').evaluate(element => element === document.activeElement), true);
  assert.equal(await routedPage.locator('#protect').isHidden(), true);
  await routedPage.setViewportSize({ width: 1280, height: 900 });
  await routedPage.evaluate(async () => { await navigator.serviceWorker.ready; });
  await routedPage.reload();
  await routedPage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await routedContext.setOffline(true);
  await routedPage.goto(origin + '/academy/');
  await routedPage.locator('#academy.active-page').waitFor();
  await routedPage.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Playground' }).click();
  assert.equal(new URL(routedPage.url()).pathname, '/playground');
  assert.equal(await routedPage.locator('#playground').isVisible(), true);
  await routedPage.goto(origin + '/lab');
  await routedPage.locator('#showcase.active-page').waitFor();
  await routedPage.locator('#message').fill('0'.repeat(32));
  await routedPage.locator('#key').fill('0'.repeat(32));
  await routedPage.locator('#key').press('Enter');
  assert.equal(await routedPage.locator('#ciphertext').innerText(), '66E94BD4EF8A2C3B884CFA59CA342B2E');
  await routedContext.close();

  // The existing cross-tool component checks exercise many controls in sequence.
  // Page visibility and navigation are covered above in an unmodified context.
  async function allToolsContext(options) {
    const context = await browser.newContext(options);
    await context.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = '[data-page] { display:block !important } #home { display:flex !important }';
        document.head.append(style);
      }, { once: true });
    });
    return context;
  }
  const url = origin + '/showcase';
  const context = await allToolsContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  const unexpectedRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (new URL(request.url()).origin !== origin || request.method() !== 'GET')) {
      unexpectedRequests.push(`${request.method()} ${new URL(request.url()).origin}`);
    }
  });
  await page.goto(origin);
  const homepageLab = page.getByRole('link', { name: 'Open AES Lab', exact: true });
  await homepageLab.click();
  assert.equal(new URL(page.url()).pathname, '/lab');
  await page.goto(origin);
  await homepageLab.focus();
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).pathname, '/lab');
  assert.equal(await page.locator('#showcase').evaluate(element => element === document.activeElement), true);
  assert.equal(await page.locator('#ciphertext').textContent(), '69C4E0D86A7B0430D8CDB78070B4C55A');
  await page.goto(url);
  await page.addScriptTag({ content: axe.source });
  const goals = page.getByRole('navigation', { name: 'Choose a goal' });
  assert.equal(await goals.getByRole('link', { name: 'Learn AES' }).getAttribute('href'), '/academy');
  assert.equal(await goals.getByRole('link', { name: 'Experiment' }).getAttribute('href'), '/playground');
  assert.equal(await goals.getByRole('link', { name: 'Protect sample data' }).getAttribute('href'), '/protect');
  await goals.getByRole('button', { name: 'Dismiss starting choices' }).click();
  assert.equal(await goals.isHidden(), true);
  await page.reload();
  assert.equal(await goals.isHidden(), true);
  await page.getByRole('button', { name: 'Show starting choices' }).click();
  assert.equal(await goals.isVisible(), true);
  assert.equal(await goals.getByRole('link', { name: 'Learn AES' }).evaluate(element => element === document.activeElement), true);
  await page.evaluate(() => { location.hash = '#academy'; });
  await page.waitForFunction(() => document.querySelector('header nav a[href="/academy"]').getAttribute('aria-current') === 'location');
  await page.setViewportSize({ width: 360, height: 900 });
  const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
  assert.equal(await mobileNav.isVisible(), true);
  assert.equal(await mobileNav.getByRole('link', { name: 'Learn' }).getAttribute('aria-current'), 'location');
  await mobileNav.locator('summary').press('Enter');
  await mobileNav.locator('summary').press('Escape');
  assert.equal(await mobileNav.locator('details').evaluate(element => element.open), false);
  assert.equal(await mobileNav.locator('summary').evaluate(element => element === document.activeElement), true);
  await mobileNav.locator('summary').click();
  await page.addScriptTag({ content: axe.source });
  const mobileMenuAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('.mobile-nav'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(mobileMenuAccessibility.violations.map(({ id }) => id), []);
  await mobileNav.getByRole('link', { name: 'Vault' }).click();
  assert.equal(await mobileNav.locator('details').evaluate(element => element.open), false);
  await page.waitForFunction(() => document.querySelector('.mobile-nav a[href="/protect#vault"]').getAttribute('aria-current') === 'location');
  assert.equal(await page.locator('#vault').evaluate(element => element === document.activeElement), true);
  assert.equal(await mobileNav.getByRole('link', { name: 'Vault', includeHidden: true }).getAttribute('aria-current'), 'location');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => history.replaceState(null, '', '/showcase'));
  await page.reload();
  await page.addScriptTag({ content: axe.source });
  const accessibility = await page.evaluate(() => window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(accessibility.violations.map(({ id, nodes }) => ({
    id, targets: nodes.map(node => node.target),
  })), []);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const lightAccessibility = await page.evaluate(() => window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(lightAccessibility.violations.map(({ id, nodes }) => ({
    id, targets: nodes.map(node => node.target),
  })), []);
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  assert.equal(await page.getByRole('checkbox', { name: 'Reduce motion' }).count(), 0);
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    window.motionCalls = 0;
    Element.prototype.animate = function (...args) { window.motionCalls++; return original.apply(this, args); };
    window.restoreAnimation = () => { Element.prototype.animate = original; };
  });
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#round-buttons').getByRole('button', { name: '1', exact: true }).click();
  await page.locator('#stage-select').selectOption('subBytes');
  assert.equal(await page.evaluate(() => window.motionCalls), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#stage-select').selectOption('shiftRows');
  assert.ok(await page.evaluate(() => window.motionCalls) > 0);
  await page.evaluate(() => window.restoreAnimation());
  await page.locator('#lab-mode').selectOption('Explore');
  await page.locator('#round-buttons').getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  assert.equal((await context.request.get(origin + '/src/secure.js')).status(), 404);
  const message = '00112233445566778899AABBCCDDEEFF';
  const key = '000102030405060708090A0B0C0D0E0F';
  const expected = encryptBlock(parseBlock(message), parseBlock(key));
  assert.equal(await page.locator('#ciphertext').innerText(), '69C4E0D86A7B0430D8CDB78070B4C55A');
  const asciiMessage = 'Hello from Lab! ';
  const asciiKey = 'Sample key 12345';
  await page.getByLabel('Message format').selectOption('ascii');
  await page.getByLabel('Key format').selectOption('ascii');
  await page.locator('#message-ascii').fill('too short');
  await page.locator('#key-ascii').fill(asciiKey);
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  assert.equal(await page.locator('#message-ascii').evaluate(element => element === document.activeElement), true);
  assert.match(await page.locator('#message-error').innerText(), /16 printable ASCII/);
  await page.locator('#message-ascii').fill('123456789012345é');
  assert.match(await page.locator('#message-ascii-preview').innerText(), /Use printable ASCII/);
  await page.locator('#message-ascii').fill(asciiMessage);
  assert.equal(await page.locator('#message-ascii-preview').innerText(), '16 / 16 bytes · 48 65 6C 6C 6F 20 66 72 6F 6D 20 4C 61 62 21 20');
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  const asciiOracle = createCipheriv('aes-128-ecb', Buffer.from(asciiKey, 'ascii'), null);
  asciiOracle.setAutoPadding(false);
  const asciiCiphertext = Buffer.concat([asciiOracle.update(Buffer.from(asciiMessage, 'ascii')), asciiOracle.final()]).toString('hex').toUpperCase();
  assert.equal(await page.locator('#ciphertext').innerText(), asciiCiphertext);
  await page.getByLabel('Key format').selectOption('hex');
  await page.locator('#key').fill(Buffer.from(asciiKey, 'ascii').toString('hex'));
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  assert.equal(await page.locator('#ciphertext').innerText(), asciiCiphertext);
  await page.getByLabel('Key format').selectOption('ascii');
  assert.equal(await page.locator('#key-ascii').inputValue(), asciiKey);
  await page.getByRole('button', { name: 'Reset to reference example' }).click();
  assert.equal(await page.getByLabel('Message format').inputValue(), 'hex');
  assert.equal(await page.getByLabel('Key format').inputValue(), 'hex');
  assert.equal(await page.locator('#ciphertext').innerText(), '69C4E0D86A7B0430D8CDB78070B4C55A');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#lab-mode').selectOption('Watch');
  const player = page.locator('#playback');
  for (const name of ['Previous operation', 'Play', 'Next operation', 'Restart']) {
    const control = player.getByRole('button', { name, exact: true });
    const size = await control.boundingBox();
    assert.ok(size.width >= 44 && size.height >= 44);
    assert.equal(await control.locator('.control-icon').getAttribute('aria-hidden'), 'true');
  }
  await player.getByRole('button', { name: 'Restart', exact: true }).press('Enter');
  assert.equal(await page.locator('#play-reset').evaluate(element => element === document.activeElement), true);
  const expectedPlayback = expected.rounds.flatMap((round, index) => [
    { round: index, stage: 'input', state: index === 0 ? message : serialize(expected.rounds[index - 1].state) },
    ...Object.entries(round.stages).map(([stage, state]) => ({ round: index, stage, state: serialize(state) })),
  ]);
  const playback = await page.evaluate(count => {
    const sample = () => ({
      round: Number(document.querySelector('#round-buttons [aria-pressed="true"]').textContent),
      stage: document.querySelector('#stage-select').value,
      state: document.querySelector('#round-hex').textContent,
    });
    const forward = [sample()];
    for (let i = 1; i < count; i++) { document.querySelector('#play-forward').click(); forward.push(sample()); }
    document.querySelector('#play-forward').click();
    const afterEnd = sample();
    const backward = [];
    for (let i = 1; i < count; i++) { document.querySelector('#play-back').click(); backward.push(sample()); }
    document.querySelector('#play-back').click();
    return { forward, afterEnd, backward, afterStart: sample() };
  }, expectedPlayback.length);
  assert.deepEqual(playback.forward, expectedPlayback);
  assert.deepEqual(playback.afterEnd, expectedPlayback.at(-1));
  assert.deepEqual(playback.backward, expectedPlayback.slice(0, -1).reverse());
  assert.deepEqual(playback.afterStart, expectedPlayback[0]);
  assert.deepEqual(await page.locator('#play-speed option').allTextContents(), ['Slow', 'Normal']);
  const speeds = await page.evaluate(() => {
    const originalSet = window.setTimeout;
    const originalClear = window.clearTimeout;
    const scheduled = [];
    const cleared = [];
    window.setTimeout = (callback, delay) => { scheduled.push(delay); return 100 + scheduled.length; };
    window.clearTimeout = id => { cleared.push(id); };
    try {
      const speed = document.querySelector('#play-speed');
      speed.value = '1800';
      document.querySelector('#play-toggle').click();
      speed.value = '1000';
      speed.dispatchEvent(new Event('change', { bubbles: true }));
      const playing = document.querySelector('#play-toggle').getAttribute('aria-pressed');
      document.querySelector('#play-toggle').click();
      return { scheduled, cleared, playing };
    } finally { window.setTimeout = originalSet; window.clearTimeout = originalClear; }
  });
  assert.deepEqual(speeds.scheduled, [1800, 1000]);
  assert.deepEqual(speeds.cleared, [101, 102]);
  assert.equal(speeds.playing, 'true');
  await page.locator('#play-speed').selectOption('1000');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#lab-mode').selectOption('Explore');
  await page.locator('#message').fill('11'.repeat(16));
  const customLabKey = '2B7E151628AED2A6ABF7158809CF4F3C';
  await page.locator('#key').fill(customLabKey);
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  const customExpected = encryptBlock(parseBlock('11'.repeat(16)), parseBlock(customLabKey));
  assert.equal(await page.locator('#ciphertext').innerText(), serialize(customExpected.ciphertext));
  const customPath = customExpected.rounds.flatMap((round, index) => [
    { round: index, stage: 'input', state: index === 0 ? '11'.repeat(16).toUpperCase() : serialize(customExpected.rounds[index - 1].state) },
    ...Object.entries(round.stages).map(([stage, state]) => ({ round: index, stage, state: serialize(state) })),
  ]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#play-reset').click();
  const customPlayback = await page.evaluate(count => {
    const sample = () => ({ round: Number(document.querySelector('#round-buttons [aria-pressed="true"]').textContent),
      stage: document.querySelector('#stage-select').value, state: document.querySelector('#round-hex').textContent });
    const forward = [sample()];
    for (let index = 1; index < count; index++) { document.querySelector('#play-forward').click(); forward.push(sample()); }
    const backward = [];
    for (let index = 1; index < count; index++) { document.querySelector('#play-back').click(); backward.push(sample()); }
    return { forward, backward };
  }, customPath.length);
  assert.deepEqual(customPlayback.forward, customPath);
  assert.deepEqual(customPlayback.backward, customPath.slice(0, -1).reverse());
  await page.locator('#lab-mode').selectOption('Deep Dive');
  const inspectorCases = await page.evaluate(() => {
    const result = [];
    const stage = document.querySelector('#stage-select');
    for (let round = 0; round <= 10; round++) {
      [...document.querySelectorAll('#round-buttons button')].find(button => button.textContent === String(round)).click();
      for (const name of Array.from(stage.options, option => option.value)) {
      stage.value = name;
      stage.dispatchEvent(new Event('change', { bubbles: true }));
      for (let index = 0; index < 16; index++) {
        document.querySelector(`#round-matrix td[data-byte-index="${index}"] button`).click();
        result.push({ round, stage: name, index, text: document.querySelector('#byte-inspector').textContent });
      }
      }
    }
    return result;
  });
  const byteHex = value => value.toString(16).padStart(2, '0').toUpperCase();
  const fieldMultiply = (value, factor) => {
    let result = 0;
    for (let bit = 0; bit < 8; bit++) {
      if (factor & 1) result ^= value;
      value = (value << 1) ^ (value & 0x80 ? 0x11b : 0);
      factor >>>= 1;
    }
    return result;
  };
  for (const item of inspectorCases) {
    const { round, stage, index, text } = item;
    const customRound = customExpected.rounds[round].stages;
    const input = round === 0 ? parseBlock('11'.repeat(16)) : customExpected.rounds[round - 1].state;
    const row = index % 4, column = Math.floor(index / 4);
    assert.ok(text.includes(`Round ${round},`));
    assert.ok(text.includes(`Row ${row}, column ${column}.`));
    if (stage === 'input') assert.ok(text.includes(`Input byte ${byteHex(input[index])}.`));
    if (stage === 'subBytes') assert.ok(text.includes(`S-box[${byteHex(input[index])}] = ${byteHex(customRound.subBytes[index])}.`));
    if (stage === 'shiftRows') assert.ok(text.includes(`Source column ${(column + row) % 4} supplies byte ${byteHex(customRound.shiftRows[index])}.`));
    if (stage === 'mixColumns') {
      const factors = [2, 3, 1, 1];
      let output = 0;
      for (let source = 0; source < 4; source++) {
        const value = customRound.shiftRows[4 * column + source];
        const factor = factors[(source - row + 4) % 4];
        const product = fieldMultiply(value, factor);
        output ^= product;
        assert.ok(text.includes(`${factor} × ${byteHex(value)} = ${byteHex(product)}`));
      }
      assert.equal(output, customRound.mixColumns[index]);
      assert.ok(text.includes(`XOR gives ${byteHex(output)}.`));
    }
    if (stage === 'addRoundKey') {
      const prior = round === 0 ? input : round === 10 ? customRound.shiftRows : customRound.mixColumns;
      assert.ok(text.includes(`${byteHex(prior[index])} XOR ${byteHex(customExpected.keys[round][index])} (K${round}) = ${byteHex(customRound.addRoundKey[index])}.`));
    }
  }
  const wordDetails = await page.evaluate(() => Array.from({ length: 44 }, (_, index) => {
    document.querySelectorAll('#words button')[index].click();
    return { text: document.querySelector('#selected-word').textContent,
      key: document.querySelector('#key-buttons [aria-pressed="true"]').textContent,
      keyHex: document.querySelector('#key-hex').textContent };
  }));
  const wordHex = bytes => Array.from(bytes, byteHex).join('');
  const rcon = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
  for (let index = 0; index < wordDetails.length; index++) {
    const detail = wordDetails[index];
    const word = customExpected.words[index];
    assert.equal(detail.key, `K${Math.floor(index / 4)}`);
    assert.equal(detail.keyHex, serialize(customExpected.keys[Math.floor(index / 4)]));
    if (index < 4) {
      assert.ok(detail.text.includes(`original key word: ${wordHex(word)}`));
      continue;
    }
    const previous = customExpected.words[index - 1];
    const prior = customExpected.words[index - 4];
    assert.ok(detail.text.includes(`Previous word w${index - 1}: ${wordHex(previous)}`));
    assert.ok(detail.text.includes(`Four words earlier w${index - 4}: ${wordHex(prior)}`));
    const transformed = Uint8Array.from(word, (value, offset) => value ^ prior[offset]);
    if (index % 4 === 0) {
      const rotated = Uint8Array.of(previous[1], previous[2], previous[3], previous[0]);
      const substituted = Uint8Array.from(rotated, value => SBOX[value]);
      assert.ok(detail.text.includes(`RotWord: ${wordHex(rotated)}`));
      assert.ok(detail.text.includes(`SubWord: ${wordHex(substituted)}`));
      assert.ok(detail.text.includes(`Rcon: ${byteHex(rcon[index / 4])}000000`));
    }
    assert.ok(detail.text.includes(`w${index - 4} XOR ${wordHex(transformed)} = ${wordHex(word)}`));
  }
  await page.locator('#round-matrix td[data-byte-index="0"] button').click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#lab-mode').selectOption('Explore');
  await page.locator('#message').fill(message);
  await page.locator('#key').fill(key);
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  for (let i = 0; i <= 10; i++) {
    for (const [prefix, label, bytes] of [
      ['round', String(i), expected.rounds[i].state],
      ['key', 'K' + i, expected.keys[i]],
    ]) {
      const selector = page.locator('#' + prefix + '-buttons').getByRole('button', { name: label, exact: true });
      await selector.press('Enter');
      assert.equal(await selector.getAttribute('aria-pressed'), 'true');
      assert.equal(await selector.evaluate(el => el === document.activeElement), true);
      assert.equal(await page.locator('#' + prefix + '-hex').innerText(), serialize(bytes));
      assert.equal(await page.locator('#active-round-key').innerText(), serialize(expected.keys[i]));
      const cells = await page.locator('#' + prefix + '-matrix td').allTextContents();
      assert.deepEqual(cells, stateMatrix(bytes).flat().map(byte => byte.toString(16).padStart(2, '0').toUpperCase()));
    }
    if ([1, 9, 10].includes(i)) {
      const prior = i === 10 ? expected.rounds[i].stages.shiftRows : expected.rounds[i].stages.mixColumns;
      const actualBits = await page.locator('#xor-inspector tbody tr').evaluateAll(rows =>
        rows.map(row => Array.from(row.querySelectorAll('td'), cell => cell.textContent).join('')));
      const bits = value => value.toString(2).padStart(8, '0');
      assert.deepEqual(actualBits, [bits(prior[0]), bits(expected.keys[i][0]), bits(expected.rounds[i].state[0])]);
    }
  }
  await page.locator('#round-buttons').getByRole('button', { name: '0', exact: true }).click();
  await page.locator('#round-matrix button').nth(12).click();
  const xorRows = await page.locator('#xor-inspector tbody tr').evaluateAll(rows =>
    rows.map(row => Array.from(row.querySelectorAll('td'), cell => cell.textContent).join('')));
  assert.deepEqual(xorRows, ['00110011', '00000011', '00110000']);
  await page.locator('#round-matrix button').nth(0).click();
  await page.locator('#round-buttons').getByRole('button', { name: '10', exact: true }).click();
  await page.getByText('View all 44 expanded words').click();
  assert.equal(await page.locator('#words > div').count(), 44);
  await page.locator('#words button').nth(4).click();
  assert.match(await page.locator('#selected-word').innerText(), /RotWord: 0D0E0F0C/);
  assert.match(await page.locator('#selected-word').innerText(), /SubWord: D7AB76FE/);
  assert.match(await page.locator('#selected-word').innerText(), /Rcon: 01000000/);
  assert.match(await page.locator('#selected-word').innerText(), /D6AA74FD/);
  assert.match(await page.locator('#key-label').innerText(), /^K1/);
  assert.match(await page.locator('#active-round-key-label').innerText(), /round 10: K10/);
  assert.equal(await page.locator('#active-round-key').innerText(), serialize(expected.keys[10]));
  await page.locator('#word-layout').selectOption('rounds');
  assert.equal(await page.locator('#words > section').count(), 11);
  assert.equal(await page.locator('#words button').count(), 44);
  assert.equal(await page.locator('#words > section').nth(1).getAttribute('aria-label'), 'Round key K1, words 4 to 7');
  assert.equal(await page.locator('#words button').nth(4).getAttribute('aria-pressed'), 'true');
  await page.locator('#words button').nth(7).press('Enter');
  assert.equal(await page.locator('#words button').nth(7).evaluate(element => element === document.activeElement), true);
  assert.match(await page.locator('#selected-word').innerText(), /Selected word w7 \/ K1/);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.addScriptTag({ content: axe.source });
  const groupedAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#words'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(groupedAccessibility.violations.map(({ id }) => id), []);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('#words button').nth(4).click();
  await page.locator('#word-layout').selectOption('words');
  assert.equal(await page.locator('#words > div').count(), 44);
  assert.equal(await page.locator('#words button').nth(4).getAttribute('aria-pressed'), 'true');
  await page.locator('#lab-try-keys').click();
  assert.equal(await page.locator('#lesson-title').innerText(), 'Key expansion');
  await page.locator('#key-buttons').getByRole('button', { name: 'K2', exact: true }).click();
  await page.locator('#lesson-return-lab').click();
  assert.equal(await page.locator('#words button').nth(4).getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#key-label').innerText(), /^K1/);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await page.getByRole('button', { name: 'Copy selected word' }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'D6AA74FD');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: () => new Promise(resolve => { window.releaseWordCopy = resolve; }),
    } });
  });
  await page.getByRole('button', { name: 'Copy selected word' }).click();
  await page.waitForFunction(() => typeof window.releaseWordCopy === 'function');
  await page.locator('#words button').nth(5).click();
  await page.evaluate(() => { window.releaseWordCopy(); delete navigator.clipboard; });
  assert.equal(await page.locator('#copy-word-status').innerText(), '');
  await page.locator('#words button').nth(4).click();
  await page.locator('#key').fill('00000000000000000000000000000000');
  await page.getByRole('button', { name: 'Copy selected word' }).click();
  assert.match(await page.locator('#copy-word-status').innerText(), /Inputs changed/);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'D6AA74FD');
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Copy selected word' }).click();
  assert.equal(await page.locator('#copy-word-status').innerText(), 'Copy cancelled.');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'D6AA74FD');
  await page.locator('#key').fill(key);
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  await page.locator('#round-buttons').getByRole('button', { name: '10', exact: true }).click();
  await page.locator('#key-buttons').getByRole('button', { name: 'K10', exact: true }).click();
  assert.equal(await page.locator('#words button').nth(40).getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#selected-word').innerText(), /w40/);
  assert.match(await page.locator('#operations').innerText(), /MixColumns is omitted/);
  assert.equal(await page.locator('#stage-select option[value=mixColumns]').count(), 0);
  await page.locator('#round-prev').click();
  await page.locator('#stage-select').selectOption('mixColumns');
  assert.equal(await page.locator('#round-hex').innerText(), serialize(expected.rounds[9].stages.mixColumns));
  await page.locator('#round-matrix').getByRole('button', { name: /^Row 2, column 1,/ }).press('Enter');
  assert.match(await page.locator('#byte-inspector').innerText(), /^Round 9, MixColumns. Row 2, column 1. Field products:/);
  await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('#byte-inspector').innerText(), /^Round 9, MixColumns. Row 2, column 2. Field products:/);
  await page.locator('#round-next').click();
  await page.getByText('View all 44 expanded words').click();
  await mkdir('docs/releases/screenshots', { recursive: true });
  if (!process.env.HEXFIELD_SKIP_SCREENSHOTS) await page.locator('#results').screenshot({ path: 'docs/releases/screenshots/p0-desktop.png' });

  await page.getByRole('button', { name: 'Guided presentation' }).click();
  for (let i = 0; i < 3; i++) await page.locator('#guide-next').click();
  assert.match(await page.locator('#guide-text').innerText(), /^4 \/ 5/);
  assert.match(await page.locator('#round-label').innerText(), /^Round 10/);
  await page.getByRole('button', { name: 'Free testing' }).click();
  const submit = page.locator('#form').getByRole('button', { name: 'Run AES', exact: true });
  await page.evaluate(() => document.querySelector('#tool-query').setAttribute('aria-invalid', 'true'));
  await page.locator('#message').fill('invalid');
  await submit.click();
  assert.equal(await page.locator('#message').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#message').evaluate(element => element === document.activeElement), true);
  await page.evaluate(() => document.querySelector('#tool-query').removeAttribute('aria-invalid'));
  assert.equal(await page.locator('#ciphertext').innerText(), '69C4E0D86A7B0430D8CDB78070B4C55A');

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.locator('#connectivity').getByText(/Offline app available/).waitFor();
  await page.evaluate(async () => {
    const cache = await caches.open('hexfield-shell-v55');
    window.savedOfflineModule = await cache.match('/src/aes.js');
    await cache.delete('/src/aes.js');
    window.dispatchEvent(new Event('online'));
  });
  await page.locator('#connectivity').getByText(/cached resources are missing/).waitFor();
  await page.evaluate(async () => {
    const unrelated = await caches.open('unrelated-fallback-test');
    await unrelated.put('/src/aes.js', new Response('unrelated cache content'));
  });
  await context.setOffline(true);
  assert.equal(await page.evaluate(async () => {
    try { await fetch('/src/aes.js', { cache: 'no-store' }); return false; }
    catch { return true; }
  }), true);
  await context.setOffline(false);
  await page.evaluate(async () => {
    const cache = await caches.open('hexfield-shell-v55');
    await cache.put('/src/aes.js', window.savedOfflineModule);
    await caches.delete('unrelated-fallback-test');
    window.dispatchEvent(new Event('online'));
  });
  await page.locator('#connectivity').getByText(/Offline app available/).waitFor();
  await context.setOffline(true);
  await page.goto(origin + '/explore');
  await page.locator('#stage-select').waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.addScriptTag({ content: axe.source });
  const mobileAccessibility = await page.evaluate(() => window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(mobileAccessibility.violations.map(({ id, nodes }) => ({
    id, targets: nodes.map(node => node.target),
  })), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.locator('#round-label').scrollIntoViewIfNeeded();
  if (!process.env.HEXFIELD_SKIP_SCREENSHOTS) await page.screenshot({ path: 'docs/releases/screenshots/p0-mobile.png' });
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#play-reset').click();
  await page.locator('#play-forward').click();
  assert.match(await page.locator('#round-label').innerText(), /Initial AddRoundKey/);
  await page.locator('#play-toggle').click();
  assert.equal(await page.locator('#play-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(await player.getByRole('button', { name: 'Pause', exact: true }).count(), 1);
  await page.locator('#round-next').click();
  assert.equal(await page.locator('#play-toggle').getAttribute('aria-pressed'), 'false');
  assert.equal(await player.getByRole('button', { name: 'Play', exact: true }).count(), 1);
  await page.locator('#play-toggle').click();
  await page.locator('#stage-select').selectOption('subBytes');
  assert.equal(await page.locator('#play-toggle').getAttribute('aria-pressed'), 'false');
  await page.locator('#play-reset').click();
  await page.locator('#lab-mode').selectOption('Deep Dive');
  assert.equal(await page.locator('#before-matrix td').count(), 16);
  await page.locator('#round-next').click();
  await page.locator('#stage-select').selectOption('subBytes');
  await page.getByText('Inspect the Rijndael S-box', { exact: true }).click();
  assert.equal(await page.locator('#sbox-grid td').count(), 256);
  assert.equal(await page.locator('#sbox-grid td[aria-current=true]').textContent(), '63');
  await page.locator('#stage-select').selectOption('shiftRows');
  await page.locator('#round-matrix button').nth(4).click();
  assert.equal(await page.locator('#before-matrix .source-byte').getAttribute('data-byte-index'), '5');
  await page.locator('#stage-select').selectOption('mixColumns');
  assert.equal(await page.locator('#before-matrix .source-byte').count(), 4);
  // Repeated long-distance keyboard/navigation checks run with the user's
  // reduced-motion preference to avoid overlapping smooth scroll animations.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const originalMatrix = await page.locator('#round-hex').innerText();
  await page.locator('#lab-try-concept').click();
  assert.equal(await page.locator('#lesson-title').innerText(), 'MixColumns');
  assert.equal(await page.locator('#practice-form').isVisible(), true);
  await page.locator('#round-next').click();
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#lesson-return-lab').click();
  assert.equal(await page.locator('#stage-select').inputValue(), 'mixColumns');
  assert.equal(await page.locator('#lab-mode').inputValue(), 'Deep Dive');
  assert.equal(await page.locator('#round-hex').innerText(), originalMatrix);
  assert.equal(await page.locator('#round-matrix button').nth(4).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#lesson-return-lab').isHidden(), true);
  for (const [stage, title] of [
    ['input', 'Mathematics and the state matrix'], ['subBytes', 'SubBytes'], ['shiftRows', 'ShiftRows'],
    ['mixColumns', 'MixColumns'], ['addRoundKey', 'AddRoundKey (Keys and XOR)'],
  ]) {
    await page.locator('#stage-select').selectOption(stage);
    await page.locator('#lab-try-concept').click();
    assert.equal(await page.locator('#lesson-title').innerText(), title);
    await page.locator('#lesson-return-lab').click();
    assert.equal(await page.locator('#stage-select').inputValue(), stage);
  }
  await page.locator('#stage-select').selectOption('subBytes');
  await page.locator('#lab-try-concept').click();
  assert.equal(await page.locator('#lesson-title').innerText(), 'SubBytes');
  await page.locator('#key').fill('0'.repeat(32));
  await page.locator('#form').getByRole('button', { name: 'Run AES', exact: true }).click();
  await page.locator('#lesson-return-lab').click();
  assert.match(await page.locator('#status').innerText(), /trace changed/);
  assert.equal(await page.locator('#key').inputValue(), '0'.repeat(32));
  await page.locator('#reset-reference').click();
  await page.locator('#round-next').click();
  await page.locator('#lesson-list button').nth(0).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#lab-mode').selectOption('Watch');
  await page.locator('#stage-select').selectOption('shiftRows');
  assert.equal(await page.locator('#round-matrix').evaluate(element => element.getAnimations({ subtree: true }).length), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.locator('#tool-query').fill('avalanche');
  assert.equal(await page.locator('#tool-matches a').count(), 1);
  await page.getByRole('dialog').getByRole('link', { name: 'Playground' }).click();
  assert.equal(new URL(page.url()).pathname, '/playground');

  const academy = page.locator('#academy');
  await academy.getByRole('button', { name: 'Watch', exact: true }).click();
  assert.match(await academy.locator('#lesson-computed').innerText(), /00112233445566778899AABBCCDDEEFF/);
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  await academy.getByRole('button', { name: 'Check practice' }).click();
  assert.equal(await academy.locator('#practice-answer').getAttribute('aria-invalid'), 'true');
  assert.equal(await academy.locator('#practice-answer').getAttribute('aria-describedby'), 'practice-hint-text practice-result');
  await academy.locator('#practice-answer').fill('EF');
  assert.equal(await academy.locator('#practice-answer').getAttribute('aria-invalid'), null);
  await academy.getByRole('button', { name: 'Check practice' }).click();
  assert.match(await academy.locator('#practice-result').innerText(), /^Try again/);
  await academy.getByRole('button', { name: 'Show worked solution' }).click();
  assert.match(await academy.locator('#practice-result').innerText(), /^Answer: EE/);
  assert.match(await academy.locator('#academy-score').innerText(), /0 of 9 practice tasks solved/);
  await academy.locator('#practice-answer').fill('ee');
  await academy.getByRole('button', { name: 'Check practice' }).click();
  assert.match(await academy.locator('#practice-result').innerText(), /does not count towards practice/);
  assert.match(await academy.locator('#academy-score').innerText(), /0 of 9 practice tasks solved/);
  const builderCells = academy.locator('#state-builder-grid td button');
  await builderCells.nth(1).press('Enter');
  assert.match(await academy.locator('#state-builder-next').innerText(), /Row 0, column 1 is not the next cell.*Next: byte 0, 00/);
  assert.match(await academy.locator('#academy-score').innerText(), /0 of 9 practice tasks solved/);
  await builderCells.nth(0).press('Enter');
  await builderCells.nth(0).press('Enter');
  assert.match(await academy.locator('#state-builder-next').innerText(), /Row 0, column 0 is already filled.*Next: byte 1, 11/);
  for (let byte = 0; byte < 16; byte++) {
    if (byte === 0) continue;
    await builderCells.nth((byte % 4) * 4 + Math.floor(byte / 4)).press('Enter');
  }
  assert.match(await academy.locator('#state-builder-next').innerText(), /All 16 bytes/);
  assert.deepEqual(await builderCells.allTextContents(), stateMatrix(parseBlock(message)).flat().map(byte => byte.toString(16).padStart(2, '0').toUpperCase()));
  assert.match(await academy.locator('#academy-score').innerText(), /1 of 9 practice tasks solved/);
  const builderAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#state-builder'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(builderAccessibility.violations.map(({ id }) => id), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await academy.getByRole('button', { name: 'Reset state exercise' }).click();
  assert.match(await academy.locator('#state-builder-next').innerText(), /Next: byte 0/);
  for (const [lesson, answerFromPrompt] of [
    [0, text => { const match = /contains byte (\d+)/.exec(text); return String(Number(match[1]) % 4); }],
    [1, text => { const match = /row (\d), column (\d)/.exec(text); return String(4 * Number(match[2]) + Number(match[1])); }],
    [3, text => { const match = /input ([0-9A-F]{2})/.exec(text); return SBOX[Number.parseInt(match[1], 16)].toString(16).padStart(2, '0'); }],
    [4, text => { const match = /Row (\d) contains (.+)\. Which byte is at column (\d)/.exec(text); return match[2].split(' ')[(Number(match[1]) + Number(match[3])) % 4]; }],
    [5, text => { const match = /to ((?:[0-9A-F]{2} ?){4})\./.exec(text); return mixColumns(parseBlock(match[1].replaceAll(' ', '') + '0'.repeat(24)))[0].toString(16).padStart(2, '0'); }],
    [6, text => { const match = /key ([0-9A-F]{32}), enter expanded word w(\d+)/.exec(text); return Array.from(expandKey(parseBlock(match[1])).words[Number(match[2])], byte => byte.toString(16).padStart(2, '0')).join(''); }],
    [7, text => { const match = /encryption round (\d+)/.exec(text); return 'K' + match[1]; }],
    [8, text => { const match = /encryption round (\d+)/.exec(text); return 'K' + match[1]; }],
  ]) {
    await academy.locator(`#lesson-list button[data-lesson-index="${lesson}"]`).click();
    await academy.getByRole('button', { name: 'Try', exact: true }).click();
    await academy.getByRole('button', { name: 'New example' }).click();
    const prompt = await academy.locator('#practice-question').innerText();
    if (lesson === 3) {
      await academy.getByRole('button', { name: 'Show practice hint' }).click();
      assert.match(await academy.locator('#practice-hint-text').innerText(), /high hexadecimal digit/);
      assert.equal(await academy.locator('#practice-answer').getAttribute('aria-describedby'), 'practice-hint-text practice-result');
      const missingCells = academy.locator('#sbox-practice-grid input');
      assert.equal(await missingCells.count(), 4);
      await academy.getByRole('button', { name: 'Check SubBytes state' }).click();
      assert.match(await academy.locator('#sbox-practice-result').innerText(), /highlighted cells/);
      for (let i = 0; i < 4; i++) {
        const source = await missingCells.nth(i).getAttribute('data-source-byte');
        await missingCells.nth(i).fill(SBOX[Number.parseInt(source, 16)].toString(16).padStart(2, '0'));
      }
      await academy.getByRole('button', { name: 'Check SubBytes state' }).click();
      assert.match(await academy.locator('#sbox-practice-result').innerText(), /^Correct/);
      const sboxAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#sbox-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(sboxAccessibility.violations.map(({ id }) => id), []);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await academy.getByRole('button', { name: 'New missing cells' }).click();
      await academy.getByRole('button', { name: 'Show SubBytes solution' }).click();
      await academy.getByRole('button', { name: 'Check SubBytes state' }).click();
      assert.match(await academy.locator('#sbox-practice-result').innerText(), /does not count as independent practice/);
    }
    if (lesson === 4) {
      const rotations = academy.locator('#shift-controls select');
      for (let row = 0; row < 4; row++) await rotations.nth(row).selectOption('0');
      await academy.getByRole('button', { name: 'Check row rotations' }).click();
      assert.match(await academy.locator('#shift-result').innerText(), /highlighted rows/);
      assert.equal(await rotations.nth(1).getAttribute('aria-invalid'), 'true');
      for (let row = 0; row < 4; row++) await rotations.nth(row).selectOption(String(row));
      await academy.getByRole('button', { name: 'Check row rotations' }).click();
      assert.match(await academy.locator('#shift-result').innerText(), /^Correct/);
      const inputRows = stateMatrix(parseBlock(message));
      const shifted = inputRows.flatMap((values, row) => values.map((_, column) => values[(column + row) % 4].toString(16).padStart(2, '0').toUpperCase()));
      assert.deepEqual(await academy.locator('#shift-output td').allTextContents(), shifted);
      const shiftAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#shift-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(shiftAccessibility.violations.map(({ id }) => id), []);
      await academy.getByRole('button', { name: 'Reset row rotations' }).click();
      await academy.getByRole('button', { name: 'Show rotation solution' }).click();
      await academy.getByRole('button', { name: 'Check row rotations' }).click();
      assert.match(await academy.locator('#shift-result').innerText(), /does not count as independent practice/);
    }
    if (lesson === 5) {
      await academy.getByRole('button', { name: 'Check field answer' }).click();
      assert.equal(await academy.locator('#field-answer').getAttribute('aria-invalid'), 'true');
      assert.equal(await academy.locator('#field-answer').getAttribute('aria-describedby'), 'field-hint field-result');
      const fieldPrompt = await academy.locator('#field-question').innerText();
      const value = Number.parseInt(/02 × ([0-9A-F]{2})/.exec(fieldPrompt)[1], 16);
      const product = ((value << 1) ^ (value & 0x80 ? 0x11b : 0)).toString(16).padStart(2, '0');
      await academy.getByRole('button', { name: 'Show field hint' }).click();
      assert.match(await academy.locator('#field-hint').innerText(), /original high bit/);
      await academy.locator('#field-answer').fill((Number.parseInt(product, 16) ^ 1).toString(16).padStart(2, '0'));
      await academy.getByRole('button', { name: 'Check field answer' }).click();
      assert.match(await academy.locator('#field-result').innerText(), /^Try again/);
      await academy.locator('#field-answer').fill(product);
      await academy.getByRole('button', { name: 'Check field answer' }).click();
      assert.match(await academy.locator('#field-result').innerText(), /^Correct/);
      const fieldAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#field-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(fieldAccessibility.violations.map(({ id }) => id), []);
      await academy.getByRole('button', { name: 'New field example' }).click();
      const revealedValue = Number.parseInt(/02 × ([0-9A-F]{2})/.exec(await academy.locator('#field-question').innerText())[1], 16);
      const revealedProduct = ((revealedValue << 1) ^ (revealedValue & 0x80 ? 0x11b : 0)).toString(16).padStart(2, '0');
      await academy.getByRole('button', { name: 'Show field solution' }).click();
      await academy.locator('#field-answer').fill(revealedProduct);
      await academy.getByRole('button', { name: 'Check field answer' }).click();
      assert.match(await academy.locator('#field-result').innerText(), /does not count as independent practice/);
      for (const [sample, expectedText] of [[0x57, /Answer: AE.*no reduction/], [0x80, /Answer: 1B.*XOR 1B/]]) {
        await page.evaluate(value => {
          const original = crypto.getRandomValues;
          crypto.getRandomValues = function (array) { if (array.length === 1) { array[0] = value; return array; } return original.call(this, array); };
          try { document.querySelector('#field-new').click(); }
          finally { crypto.getRandomValues = original; }
        }, sample);
        await academy.getByRole('button', { name: 'Show field solution' }).click();
        assert.match(await academy.locator('#field-result').innerText(), expectedText);
      }
      await academy.locator('#field-factor').selectOption('3');
      for (const value of [0x00, 0x57, 0x80, 0xff]) {
        await page.evaluate(sample => {
          const original = crypto.getRandomValues;
          crypto.getRandomValues = function (array) { if (array.length === 1) { array[0] = sample; return array; } return original.call(this, array); };
          try { document.querySelector('#field-new').click(); }
          finally { crypto.getRandomValues = original; }
        }, value);
        assert.match(await academy.locator('#field-question').innerText(), /^Compute 03/);
        const product = (((value << 1) ^ (value & 0x80 ? 0x11b : 0)) ^ value).toString(16).padStart(2, '0');
        await academy.locator('#field-answer').fill(product);
        await academy.getByRole('button', { name: 'Check field answer' }).click();
        assert.match(await academy.locator('#field-result').innerText(), /^Correct.*original/);
      }
      await academy.getByRole('button', { name: 'Show field hint' }).click();
      assert.match(await academy.locator('#field-hint').innerText(), /For 03/);
      await academy.getByRole('button', { name: 'Show field solution' }).click();
      await academy.getByRole('button', { name: 'Check field answer' }).click();
      assert.match(await academy.locator('#field-result').innerText(), /does not count as independent practice/);
    }
    if (lesson === 7) {
      for (const [sample, expectedOrder] of [[0, ['SubBytes', 'ShiftRows', 'MixColumns', 'AddRoundKey']], [1, ['SubBytes', 'ShiftRows', 'AddRoundKey']]]) {
        await page.evaluate(value => {
          const original = crypto.getRandomValues;
          crypto.getRandomValues = function (array) { if (array.length === 1) { array[0] = value; return array; } return original.call(this, array); };
          try { document.querySelector('#order-new').click(); }
          finally { crypto.getRandomValues = original; }
        }, sample);
        const operations = academy.locator('#order-controls select');
        assert.equal(await operations.count(), expectedOrder.length);
        for (let i = 0; i < expectedOrder.length; i++) await operations.nth(i).selectOption('AddRoundKey');
        await academy.getByRole('button', { name: 'Check round order' }).click();
        assert.match(await academy.locator('#order-result').innerText(), /highlighted positions/);
        for (let i = 0; i < expectedOrder.length; i++) await operations.nth(i).selectOption(expectedOrder[i]);
        await academy.getByRole('button', { name: 'Check round order' }).click();
        assert.match(await academy.locator('#order-result').innerText(), /^Correct/);
      }
      const orderAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#order-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(orderAccessibility.violations.map(({ id }) => id), []);
      await academy.getByRole('button', { name: 'New round example' }).click();
      await academy.getByRole('button', { name: 'Show round solution' }).click();
      await academy.getByRole('button', { name: 'Check round order' }).click();
      assert.match(await academy.locator('#order-result').innerText(), /does not count as independent practice/);
      for (const index of [0, 7, 15]) {
        await page.evaluate(value => {
          const original = crypto.getRandomValues;
          crypto.getRandomValues = function (array) { if (array.length === 2) { array[0] = value; array[1] = 3; return array; } return original.call(this, array); };
          try { document.querySelector('#diagnosis-new').click(); }
          finally { crypto.getRandomValues = original; }
        }, index);
        const expectedState = await academy.locator('#diagnosis-expected').innerText();
        const submittedState = await academy.locator('#diagnosis-submitted').innerText();
        assert.equal(expectedState, '89D810E8855ACE682D1843D8CB128FE4');
        const differences = Array.from({ length: 16 }, (_, byte) => byte).filter(byte => expectedState.slice(byte * 2, byte * 2 + 2) !== submittedState.slice(byte * 2, byte * 2 + 2));
        assert.deepEqual(differences, [index]);
        await academy.locator('#diagnosis-answer').fill(String((index + 1) % 16));
        await academy.getByRole('button', { name: 'Check trace diagnosis' }).click();
        assert.match(await academy.locator('#diagnosis-result').innerText(), /^Try again/);
        await academy.locator('#diagnosis-answer').fill(String(index));
        await academy.getByRole('button', { name: 'Check trace diagnosis' }).click();
        assert.match(await academy.locator('#diagnosis-result').innerText(), /^Correct/);
      }
      await academy.getByRole('button', { name: 'Show trace solution' }).click();
      await academy.getByRole('button', { name: 'Check trace diagnosis' }).click();
      assert.match(await academy.locator('#diagnosis-result').innerText(), /does not count as independent practice/);
      const diagnosisAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#diagnosis-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(diagnosisAccessibility.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), []);
    }
    if (lesson === 8) {
      for (const [index, forward, inverse] of [[0, 'AddRoundKey', 'AddRoundKey'], [1, 'SubBytes', 'InvSubBytes'], [2, 'ShiftRows', 'InvShiftRows'], [3, 'MixColumns', 'InvMixColumns']]) {
        await page.evaluate(value => {
          const original = crypto.getRandomValues;
          crypto.getRandomValues = function (array) { if (array.length === 1) { array[0] = value; return array; } return original.call(this, array); };
          try { document.querySelector('#inverse-new').click(); }
          finally { crypto.getRandomValues = original; }
        }, index);
        assert.match(await academy.locator('#inverse-question').innerText(), new RegExp(forward));
        await academy.locator('#inverse-answer').selectOption(index === 0 ? 'InvSubBytes' : 'AddRoundKey');
        await academy.getByRole('button', { name: 'Check inverse operation' }).click();
        assert.match(await academy.locator('#inverse-result').innerText(), /^Try again/);
        assert.equal(await academy.locator('#inverse-answer').getAttribute('aria-invalid'), 'true');
        await academy.locator('#inverse-answer').selectOption(inverse);
        assert.equal(await academy.locator('#inverse-answer').getAttribute('aria-invalid'), null);
        assert.equal(await academy.locator('#inverse-result').innerText(), '');
        await academy.getByRole('button', { name: 'Check inverse operation' }).click();
        assert.match(await academy.locator('#inverse-result').innerText(), /^Correct/);
      }
      const inverseAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#inverse-practice'), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      }));
      assert.deepEqual(inverseAccessibility.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), []);
      await academy.getByRole('button', { name: 'New inverse example' }).click();
      await academy.getByRole('button', { name: 'Show inverse solution' }).click();
      await academy.getByRole('button', { name: 'Check inverse operation' }).click();
      assert.match(await academy.locator('#inverse-result').innerText(), /does not count as independent practice/);
    }
    await academy.locator('#practice-answer').fill(answerFromPrompt(prompt));
    await academy.getByRole('button', { name: 'Check practice' }).click();
    assert.match(await academy.locator('#practice-result').innerText(), /^Correct/);
  }
  await academy.locator('#lesson-list button').nth(0).click();
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  await academy.getByRole('button', { name: 'Show hint' }).click();
  assert.match(await academy.locator('#hint-text').innerText(), /Divide the block size/);
  await academy.getByRole('radio', { name: '16', exact: true }).check();
  await academy.getByRole('button', { name: 'Check answer' }).click();
  assert.match(await academy.locator('#quiz-result').innerText(), /^Correct/);
  const reviewControl = academy.getByRole('button', { name: 'Review', exact: true });
  assert.equal(await reviewControl.innerText(), '');
  await reviewControl.press('Enter');
  assert.equal(await reviewControl.getAttribute('aria-pressed'), 'true');
  assert.match(await academy.locator('#lesson-review').innerText(), /^Correct/);
  await academy.getByRole('button', { name: 'Practise this topic again' }).click();
  assert.equal(await academy.getByRole('button', { name: 'Try', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await academy.locator('#quiz input').first().evaluate(element => element === document.activeElement), true);
  await academy.getByRole('button', { name: 'Review', exact: true }).click();
  await academy.getByRole('button', { name: 'Next module: Mathematics and the state matrix' }).click();
  assert.equal(await academy.locator('#lesson-title').innerText(), 'Mathematics and the state matrix');
  assert.equal(await academy.locator('#lesson-title').evaluate(element => element === document.activeElement), true);
  assert.deepEqual(await academy.locator('#lesson-list button').evaluateAll(buttons => buttons.map(button => Number(button.dataset.lessonIndex))), [0, 1, 3, 4, 5, 2, 6, 7, 8]);
  await academy.getByRole('button', { name: 'Review', exact: true }).click();
  assert.equal(await academy.locator('#lesson-next').innerText(), 'Next module: SubBytes');
  await academy.locator('#lesson-list [data-lesson-index="7"]').click();
  await academy.getByRole('button', { name: 'Watch', exact: true }).click();
  await academy.locator('#lesson-round').selectOption('2');
  assert.match(await academy.locator('#lesson-computed').innerText(), /4915598F55E5D7A0DACA94FA1F0A63F7/);
  await academy.getByRole('link', { name: 'Inspect in Lab', exact: true }).click();
  assert.equal(await page.locator('#round-label').innerText(), 'Round 2 / Result');
  await academy.locator('#lesson-list [data-lesson-index="1"]').click();
  await academy.getByRole('button', { name: 'Learn', exact: true }).click();
  assert.equal(await academy.getByRole('button', { name: 'Learn', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.match(await academy.locator('#lesson-detail').innerText(), /0x11B/);
  await academy.getByRole('button', { name: 'Watch', exact: true }).click();
  assert.match(await academy.locator('#lesson-computed').innerText(), /Round 0 \/ AddRoundKey/);
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  assert.equal(await academy.locator('#binary-practice').isVisible(), true);
  assert.equal(await academy.locator('#field-practice').isVisible(), true);
  await academy.getByRole('button', { name: 'New XOR example' }).click();
  const mathXor = /Compute ([0-9A-F]{2}) XOR ([0-9A-F]{2})/.exec(await academy.locator('#practice-question').innerText());
  assert.ok(mathXor);
  await academy.getByRole('button', { name: 'Show practice hint' }).click();
  assert.match(await academy.locator('#practice-hint-text').innerText(), /different bits/);
  await academy.locator('#practice-answer').fill((parseInt(mathXor[1], 16) ^ parseInt(mathXor[2], 16)).toString(16).padStart(2, '0'));
  await academy.getByRole('button', { name: 'Check practice' }).click();
  assert.match(await academy.locator('#practice-result').innerText(), /^Correct/);
  const practiceAnswers = [
    message.slice(28, 30), '2', (0x5f ^ 0xd6).toString(16), SBOX[0x53].toString(16), '55',
    mixColumns(parseBlock('DB135345000000000000000000000000'))[0].toString(16),
    serialize(expected.keys[1]).slice(0, 8), 'MixColumns', 'K10',
  ];
  for (let i = 0; i < practiceAnswers.length; i++) {
    await academy.locator(`#lesson-list button[data-lesson-index="${i}"]`).click();
    assert.match(await academy.locator('#lesson-detail').innerText(), /Common misconception:/);
    await academy.getByRole('button', { name: 'Try', exact: true }).click();
    await academy.locator('#practice-answer').fill(practiceAnswers[i]);
    await academy.getByRole('button', { name: 'Check practice' }).click();
    assert.match(await academy.locator('#practice-result').innerText(), /^Correct/);
  }
  await academy.locator('#lesson-list button[data-lesson-index="2"]').click();
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  await academy.getByRole('button', { name: 'New example' }).click();
  const xorPrompt = await academy.locator('#practice-question').innerText();
  const xorParts = /Compute ([0-9A-F]{2}) XOR ([0-9A-F]{2})/.exec(xorPrompt);
  assert.ok(xorParts);
  const xorAnswer = (Number.parseInt(xorParts[1], 16) ^ Number.parseInt(xorParts[2], 16)).toString(16).padStart(2, '0');
  await academy.locator('#practice-answer').fill(xorAnswer);
  await academy.getByRole('button', { name: 'Check practice' }).click();
  assert.match(await academy.locator('#practice-result').innerText(), /^Correct/);
  await academy.getByRole('button', { name: /09.*AES decryption/ }).click();
  await academy.getByRole('button', { name: 'Watch', exact: true }).click();
  assert.equal(await academy.locator('#inverse-step option').count(), 40);
  assert.equal(await academy.getByRole('link', { name: 'Compare the final encryption round in Lab' }).isVisible(), true);
  await academy.locator('#inverse-step').selectOption('39');
  assert.match(await academy.locator('#inverse-matrix').innerText(), /00/);
  await academy.getByRole('button', { name: 'Check reference round trip' }).click();
  assert.match(await academy.locator('#round-trip-result').innerText(), /Round trip passed/);

  const challengeFields = academy.locator('#challenge-questions input');
  const answers = ['EE', 'D6AA74FD', 'ED', '55', '8E', '89', 'MixColumns', '89', 'yes', 'after'];
  for (let i = 0; i < answers.length - 2; i++) await challengeFields.nth(i).fill(answers[i]);
  const scoreChallenge = academy.getByRole('button', { name: 'Score challenge' });
  await academy.getByRole('button', { name: 'Hint for question 9' }).click();
  assert.match(await academy.locator('#challenge-hint-8').innerText(), /all 16 bytes/);
  await scoreChallenge.click();
  assert.match(await academy.locator('#challenge-score').innerText(), /^8 of 10 correct. Review/);
  const remediation = academy.locator('#academy-remediation');
  assert.equal(await remediation.locator('a').count(), 2);
  assert.equal(await remediation.getByRole('link', { name: 'Practise Encryption rounds' }).count(), 1);
  const remediationAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#academy-remediation'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(remediationAccessibility.violations.map(({ id }) => id), []);
  assert.ok(await page.evaluate(() => localStorage.getItem('hexfield-learning-v1')));
  await remediation.getByRole('link', { name: 'Practise Encryption rounds' }).click();
  assert.equal(await academy.locator('#lesson-title').innerText(), 'Encryption rounds');
  assert.equal(await academy.getByRole('button', { name: 'Try', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await academy.locator('#lesson-title').evaluate(element => element === document.activeElement), true);
  await remediation.getByRole('link', { name: 'Review authenticated decryption' }).click();
  assert.equal(await page.locator('#authentication-help').evaluate(element => element.open), true);
  assert.equal(await page.locator('#authentication-help summary').evaluate(element => element === document.activeElement), true);
  assert.equal(await challengeFields.nth(8).getAttribute('aria-invalid'), 'true');
  assert.equal(await challengeFields.nth(8).getAttribute('aria-describedby'), 'challenge-hint-8 challenge-feedback-8');
  assert.equal(await academy.locator('#challenge-feedback-8 a').innerText(), 'Review Encryption rounds');
  assert.equal(await academy.locator('#challenge-feedback-9 a').getAttribute('href'), '/help#authentication-help');
  await academy.locator('#challenge-feedback-9 a').click();
  assert.equal(await page.locator('#authentication-help').evaluate(element => element.open), true);
  assert.equal(await page.locator('#authentication-help summary').evaluate(element => element === document.activeElement), true);
  await academy.locator('#challenge-feedback-8 a').click();
  assert.equal(await academy.locator('#lesson-title').innerText(), 'Encryption rounds');
  assert.match(await academy.locator('#lesson-detail').innerText(), /Round 10 uses K10/);
  assert.equal(await academy.locator('#lesson-title').evaluate(element => element === document.activeElement), true);
  assert.equal(await challengeFields.nth(0).inputValue(), answers[0]);
  assert.equal(await scoreChallenge.isDisabled(), true);
  await academy.getByRole('button', { name: 'Start fresh challenge' }).click();
  assert.equal(await challengeFields.nth(0).inputValue(), '');
  assert.equal(await challengeFields.nth(0).evaluate(element => element === document.activeElement), true);
  const prompts = await academy.locator('#challenge-questions label').allInnerTexts();
  const layout = /row (\d), column (\d)/.exec(prompts[0]);
  const keyPrompt = /key ([0-9A-F]{32}), enter expanded word w(\d+)/.exec(prompts[1]);
  const box = /input ([0-9A-F]{2})/.exec(prompts[2]);
  const shift = /Row (\d) contains (.+)\. Which byte is at column (\d)/.exec(prompts[3]);
  const mix = /to ((?:[0-9A-F]{2} ?){4})\./.exec(prompts[4]);
  const xor = /Compute ([0-9A-F]{2}) XOR ([0-9A-F]{2})/.exec(prompts[5]);
  const tracePrompt = /Expected round 1 state: ([0-9A-F]{32}).*zero-based index (\d+)/.exec(prompts[7]);
  const ciphertextPrompt = /Expected ciphertext: ([0-9A-F]{32}). Candidate ciphertext: ([0-9A-F]{32})/.exec(prompts[8]);
  const freshAnswers = [
    String(4 * Number(layout[2]) + Number(layout[1])),
    Array.from(expandKey(parseBlock(keyPrompt[1])).words[Number(keyPrompt[2])], byte => byte.toString(16).padStart(2, '0')).join(''),
    SBOX[Number.parseInt(box[1], 16)].toString(16).padStart(2, '0'),
    shift[2].split(' ')[(Number(shift[1]) + Number(shift[3])) % 4],
    mixColumns(parseBlock(mix[1].replaceAll(' ', '') + '0'.repeat(24)))[0].toString(16).padStart(2, '0'),
    (Number.parseInt(xor[1], 16) ^ Number.parseInt(xor[2], 16)).toString(16).padStart(2, '0'),
    answers[6],
    tracePrompt[1].slice(2 * Number(tracePrompt[2]), 2 * Number(tracePrompt[2]) + 2),
    ciphertextPrompt[1] === ciphertextPrompt[2] ? 'yes' : 'no', '',
  ];
  for (let i = 0; i < freshAnswers.length; i++) await challengeFields.nth(i).fill(freshAnswers[i]);
  await scoreChallenge.click();
  assert.match(await academy.locator('#challenge-score').innerText(), /^9 of 10 correct. Mastery reached/);
  for (const mismatch of [0, 1]) {
    await page.evaluate(value => {
      const original = crypto.getRandomValues;
      crypto.getRandomValues = function (array) {
        const result = original.call(this, array);
        if (array.length === 3) for (let i = 0; i < 3; i++) array[i] = (array[i] & 0xfe) | value;
        return result;
      };
      try { document.querySelector('#new-challenge').click(); }
      finally { crypto.getRandomValues = original; }
    }, mismatch);
    const prompt = await academy.locator('#challenge-questions label').nth(8).innerText();
    const values = /Expected ciphertext: ([0-9A-F]{32}). Candidate ciphertext: ([0-9A-F]{32})/.exec(prompt);
    assert.equal(values[1] === values[2], mismatch === 0);
    await challengeFields.nth(8).fill(mismatch ? 'no' : 'yes');
    const roundPrompt = await academy.locator('#challenge-questions label').nth(6).innerText();
    assert.match(roundPrompt, /absent from round 10/);
    await challengeFields.nth(6).fill('MixColumns');
    await challengeFields.nth(9).fill(mismatch ? 'no' : 'after');
    await scoreChallenge.click();
    assert.match(await academy.locator('#challenge-feedback-8').innerText(), /^Correct/);
    assert.match(await academy.locator('#challenge-feedback-6').innerText(), /^Correct/);
    assert.match(await academy.locator('#challenge-feedback-9').innerText(), /^Correct/);
  }
  assert.ok(await page.evaluate(() => localStorage.getItem('hexfield-learning-v1')));
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('hexfield-learning-v1')));
  assert.deepEqual([...progress.practiced].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(progress.practiceAttempts[0], 4);
  assert.equal(progress.hintUses[0], 1);
  assert.equal(JSON.stringify(progress).includes(message), false);
  await academy.locator('#lesson-list button').nth(0).click();
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  const binaryPrompt = await academy.locator('#binary-question').innerText();
  const binaryBits = /([01]{8})/.exec(binaryPrompt)[1];
  const binaryAnswer = Number.parseInt(binaryBits, 2).toString(16).padStart(2, '0');
  await academy.locator('#binary-answer').fill(binaryAnswer === '00' ? '01' : '00');
  await academy.getByRole('button', { name: 'Check binary conversion' }).click();
  assert.match(await academy.locator('#binary-result').innerText(), /^Try again/);
  await academy.locator('#binary-answer').fill(binaryAnswer);
  await academy.getByRole('button', { name: 'Check binary conversion' }).click();
  assert.match(await academy.locator('#binary-result').innerText(), /^Correct/);
  await academy.getByRole('button', { name: 'Show binary solution' }).click();
  await academy.getByRole('button', { name: 'Check binary conversion' }).click();
  assert.match(await academy.locator('#binary-result').innerText(), /does not count as independent practice/);
  const binaryAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#binary-practice'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(binaryAccessibility.violations.map(({ id }) => id), []);
  await page.getByRole('button', { name: 'Run A in Lab' }).click();
  assert.equal(await page.locator('#round-label').evaluate(element => element === document.activeElement), true);
  assert.equal(await page.locator('#ciphertext').innerText(), '69C4E0D86A7B0430D8CDB78070B4C55A');
  await page.getByRole('link', { name: 'Return to comparison' }).click();
  await page.locator('#experiment-mode').selectOption('single');
  await page.locator('#playground').getByRole('button', { name: 'Run AES', exact: true }).click();
  assert.equal(await page.locator('#single-ciphertext').innerText(), '69C4E0D86A7B0430D8CDB78070B4C55A');
  await page.locator('#single-rounds').getByRole('button', { name: 'R10' }).click();
  assert.equal(await page.locator('#single-stage option[value="mixColumns"]').count(), 0);
  await page.locator('#single-stage').selectOption('shiftRows');
  assert.equal(await page.locator('#single-state').innerText(), '7AD5FDA789EF4E272BCA100B3D9FF59F');
  assert.equal(await page.locator('#single-key').innerText(), '13111D7FE3944A17F307A78B4D2B30C5');
  const [singleDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export single-run ciphertext' }).click(),
  ]);
  const singleReport = JSON.parse(await readFile(await singleDownload.path(), 'utf8'));
  assert.equal(singleReport.ciphertext, '69C4E0D86A7B0430D8CDB78070B4C55A');
  assert.ok(![message, key, '7AD5FDA789EF4E272BCA100B3D9FF59F'].some(secret => JSON.stringify(singleReport).includes(secret)));
  const singleAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#single-run'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(singleAccessibility.violations.map(({ id }) => id), []);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  const singleMobile = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const { violations } = await window.axe.run(document.querySelector('#single-run'), {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return { overflow: document.documentElement.scrollWidth > innerWidth, violations: violations.map(({ id }) => id) };
  });
  assert.deepEqual(singleMobile, { overflow: false, violations: [] });
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Inspect this stage in Lab' }).click();
  assert.match(await page.locator('#round-label').innerText(), /Round 10 \/ ShiftRows/);
  await page.getByRole('link', { name: 'Return to single run' }).click();
  assert.equal(await page.locator('#single-title').evaluate(element => element === document.activeElement), true);
  await page.locator('#msg-a').fill('0'.repeat(32));
  assert.equal(await page.locator('#single-run').isHidden(), true);
  await page.locator('#load-comparison-reference').click();
  await page.locator('#experiment-mode').selectOption('avalanche');
  await page.locator('#flip-target').selectOption('message');
  await page.locator('#flip-index').fill('0');
  await page.locator('#flip-index').press('Enter');
  assert.equal(await page.locator('#msg-b').inputValue(), '80112233445566778899AABBCCDDEEFF');
  assert.equal(await page.locator('#key-b').inputValue(), key);
  const avalancheOracle = encryptBlock(parseBlock('80112233445566778899AABBCCDDEEFF'), parseBlock(key));
  const finalBits = [...expected.ciphertext].reduce((sum, byte, index) =>
    sum + (byte ^ avalancheOracle.ciphertext[index]).toString(2).replaceAll('0', '').length, 0);
  assert.equal(await page.locator('#final-distance').innerText(), `Final ciphertext: ${finalBits} of 128 bits differ.`);
  await page.locator('#compare-rounds').getByRole('button', { name: '10', exact: true }).click();
  await page.getByText('View operation differences for this round').click();
  assert.deepEqual(await page.locator('#stage-distance-table tbody th').allTextContents(), ['SubBytes', 'ShiftRows', 'AddRoundKey / round result']);
  await page.getByRole('link', { name: 'Inspect execution B in Lab' }).click();
  assert.equal(await page.locator('#message').inputValue(), '80112233445566778899AABBCCDDEEFF');
  await page.getByRole('link', { name: 'Return to comparison' }).click();
  await page.locator('#flip-index').fill('1');
  assert.equal(await page.locator('#comparison').isHidden(), true);
  await page.locator('#experiment-mode').selectOption('compare');
  await page.locator('#flip-target').selectOption('key');
  await page.locator('#flip-index').fill('127');
  await page.locator('#load-comparison-reference').click();
  await page.locator('#check-comparison-reference').click();
  await page.locator('#comparison-reference-status').getByText(/Published ciphertext matches.*Browser Web Crypto matches/).waitFor();
  await page.locator('#msg-a').fill('0'.repeat(32));
  assert.match(await page.locator('#comparison-reference-status').innerText(), /Inputs changed/);
  await page.locator('#check-comparison-reference').click();
  assert.match(await page.locator('#comparison-reference-status').innerText(), /No published reference/);
  await page.locator('#load-comparison-reference').click();
  await page.locator('#flip-bit').click();
  assert.equal(await page.locator('#key-b').inputValue(), '000102030405060708090A0B0C0D0E0E');
  assert.equal(await page.locator('#msg-b').inputValue(), message);
  assert.match(await page.locator('#redacted-replay-status').innerText(), /can be reproduced/);
  assert.match(await page.locator('#redacted-report-help').innerText(), /measurements still reveal information/);
  assert.equal(await page.locator('#export-report').getAttribute('aria-describedby'), 'redacted-report-help redacted-replay-status');
  assert.equal(await page.locator('#export-full-report').getAttribute('aria-describedby'), 'full-report-help');
  assert.match(await page.locator('#distance-chart > div').first().innerText(), /1 \/ 128/);
  const [redactedDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export redacted report' }).click(),
  ]);
  const redactedText = await readFile(await redactedDownload.path(), 'utf8');
  const redacted = JSON.parse(redactedText);
  assert.deepEqual(redacted.comparison, { fixture: 'fips-197-aes128-v1', target: 'key', bit: 127 });
  assert.equal(redacted.rounds.length, 11);
  assert.equal(redacted.rounds[0].differingBits, 1);
  await page.getByText('View round differences as a table').click();
  const tableRows = await page.locator('#distance-table tbody tr').evaluateAll(rows =>
    rows.map(row => ({ round: Number(row.querySelector('th').textContent), differingBits: Number(row.querySelector('td').textContent) })));
  assert.deepEqual(tableRows, redacted.rounds.map(({ round, differingBits }) => ({ round, differingBits })));
  const tableAccessibility = await page.evaluate(() => window.axe.run(document.querySelector('#distance-table'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(tableAccessibility.violations.map(({ id }) => id), []);
  assert.equal(redactedText.includes(key), false);
  assert.equal(redactedText.includes(message), false);
  let cancelledDownloads = 0;
  const countCancelledDownload = () => { cancelledDownloads++; };
  page.on('download', countCancelledDownload);
  page.once('dialog', async dialog => {
    assert.match(dialog.message(), /both messages and both AES keys in plaintext/);
    await dialog.dismiss();
  });
  await page.locator('#export-full-report').click();
  await page.waitForTimeout(200);
  page.off('download', countCancelledDownload);
  assert.equal(cancelledDownloads, 0);
  page.once('dialog', dialog => dialog.accept());
  const [fullDownload] = await Promise.all([
    page.waitForEvent('download'), page.locator('#export-full-report').click(),
  ]);
  const full = JSON.parse(await readFile(await fullDownload.path(), 'utf8'));
  assert.equal(full.comparison.messageA, message);
  assert.equal(full.comparison.keyA, key);
  await page.evaluate(() => {
    document.querySelector('#msg-a').value = '22'.repeat(16);
    document.querySelector('#export-report').click();
  });
  assert.match(await page.locator('#compare-status').innerText(), /Inputs changed/);
  assert.equal(await page.locator('#export-report').isDisabled(), true);
  assert.equal(await page.locator('#compare-inspect').getAttribute('aria-disabled'), 'true');
  await page.locator('#msg-a').fill(message);
  await page.locator('#flip-bit').click();
  const replayA = encryptBlock(parseBlock(full.comparison.messageA), parseBlock(full.comparison.keyA));
  const replayB = encryptBlock(parseBlock(full.comparison.messageB), parseBlock(full.comparison.keyB));
  for (const round of full.rounds) {
    const difference = replayA.rounds[round.round].state.reduce((sum, value, index) =>
      sum + (value ^ replayB.rounds[round.round].state[index]).toString(2).replaceAll('0', '').length, 0);
    assert.equal(round.differingBits, difference);
  }
  const opensslCiphertext = (block, aesKey) => {
    const cipher = createCipheriv('aes-128-ecb', Buffer.from(aesKey, 'hex'), null);
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(Buffer.from(block, 'hex')), cipher.final()]);
  };
  const oracleA = opensslCiphertext(full.comparison.messageA, full.comparison.keyA);
  const oracleB = opensslCiphertext(full.comparison.messageB, full.comparison.keyB);
  const oracleDistance = oracleA.reduce((sum, value, index) =>
    sum + (value ^ oracleB[index]).toString(2).replaceAll('0', '').length, 0);
  assert.equal(full.rounds[10].differingBits, oracleDistance);
  const customMessage = '102132435465768798A9BACBDCEDFE0F';
  await page.locator('#msg-a').fill(customMessage);
  await page.locator('#flip-bit').click();
  assert.match(await page.locator('#redacted-replay-status').innerText(), /cannot reproduce/);
  const [customDownload] = await Promise.all([
    page.waitForEvent('download'), page.locator('#export-report').click(),
  ]);
  const customText = await readFile(await customDownload.path(), 'utf8');
  assert.equal(JSON.parse(customText).comparison.fixture, null);
  assert.equal(customText.includes(customMessage), false);
  assert.equal(customText.includes(key), false);
  await page.locator('#flip-index').fill('128');
  await page.locator('#flip-bit').click();
  assert.equal(await page.locator('#flip-index').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#flip-index').evaluate(element => element === document.activeElement), true);
  await page.locator('#flip-index').fill('127');
  assert.equal(await page.locator('#flip-index').getAttribute('aria-invalid'), null);
  await page.locator('#msg-a').fill('invalid');
  await page.locator('#flip-bit').click();
  assert.equal(await page.locator('#msg-a').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#msg-a').getAttribute('aria-describedby'), 'compare-status');
  assert.equal(await page.locator('#msg-a').evaluate(element => element === document.activeElement), true);
  await page.locator('#msg-a').fill(message);
  assert.equal(await page.locator('#msg-a').getAttribute('aria-invalid'), null);
  await page.locator('#flip-bit').click();
  await page.locator('#msg-b').fill('invalid');
  assert.match(await page.locator('#redacted-replay-status').innerText(), /Compare traces to update/);
  await page.locator('#compare-rounds').getByRole('button', { name: '1', exact: true }).click();
  assert.match(await page.locator('#redacted-replay-status').innerText(), /Compare traces to update/);
  assert.equal(await page.locator('#save-recipe').isDisabled(), true);
  assert.equal(await page.locator('#export-report').isDisabled(), true);
  assert.equal(await page.locator('#export-full-report').isDisabled(), true);
  assert.equal(await page.locator('#compare-inspect').getAttribute('aria-disabled'), 'true');
  await page.getByRole('button', { name: 'Compare traces ↗' }).click();
  assert.equal(await page.locator('#export-report').isDisabled(), true);
  await page.locator('#flip-bit').click();
  assert.equal(await page.locator('#export-report').isEnabled(), true);
  await page.locator('#save-recipe').click();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hexfield-public-recipes-v1'))), [
    { fixture: 'fips-197-aes128-v1', target: 'key', bit: 127 },
  ]);
  await page.locator('#compare-rounds').getByRole('button', { name: '1', exact: true }).click();
  await page.locator('#compare-stage').selectOption('mixColumns');
  assert.equal(await page.locator('#matrix-a table').getAttribute('aria-label'), 'Execution A round 1, MixColumns');
  assert.equal(await page.locator('#matrix-b table').getAttribute('aria-label'), 'Execution B round 1, MixColumns');
  assert.equal(await page.locator('#hex-a').innerText(), serialize(expected.rounds[1].stages.mixColumns));
  await page.getByRole('link', { name: 'Inspect execution A in Lab' }).click();
  assert.match(await page.locator('#round-label').innerText(), /Round 1 \/ MixColumns/);
  await page.getByRole('link', { name: 'Return to comparison' }).click();
  assert.equal(await page.locator('#comparison-title').evaluate(element => element === document.activeElement), true);
  assert.equal(await page.locator('#compare-stage').inputValue(), 'mixColumns');
  assert.equal(await page.locator('#compare-rounds').getByRole('button', { name: '1', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#hex-a').innerText(), serialize(expected.rounds[1].stages.mixColumns));
  const sampleKey = '00112233445566778899AABBCCDDEEFF';
  const sample = await buildPackage([
    { name: 'sample.txt', type: 'text', bytes: new TextEncoder().encode('Offline package round trip') },
  ], { mode: 'key', secret: sampleKey });
  await page.locator('#vault-import-file').setInputFiles({ name: 'bad.aesx', buffer: Buffer.from('invalid') });
  await page.getByRole('button', { name: 'Import to Vault' }).click();
  await page.locator('#vault-import-status').getByText(/Could not import/).waitFor();
  await page.locator('#vault-import-file').setInputFiles({ name: 'private-name.aesx', buffer: Buffer.from(sample) });
  await page.locator('#vault-import-label').fill('Imported example');
  await page.getByRole('button', { name: 'Import to Vault' }).click();
  await page.locator('#vault-import-status').getByText(/Encrypted package imported/).waitFor();
  await page.getByRole('button', { name: 'Open Imported example in Receive' }).click();
  await page.locator('#receive-secret').fill(sampleKey);
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.getByRole('button', { name: 'Show text preview for sample.txt' }).click();
  await page.locator('#receive-files pre').getByText('Offline package round trip').waitFor();
  for (const duringAuthentication of [true, false]) {
    if (!duringAuthentication) {
      await page.locator('#vault-import-file').setInputFiles({ name: 'sample.aesx', buffer: Buffer.from(sample) });
      await page.locator('#vault-import-label').fill('Imported example');
      await page.getByRole('button', { name: 'Import to Vault' }).click();
      await page.getByRole('button', { name: 'Open Imported example in Receive' }).click();
      await page.locator('#receive-secret').fill(sampleKey);
    }
    const removePackageTab = await context.newPage();
    await removePackageTab.goto(origin + '/#vault');
    if (duringAuthentication) {
      await page.evaluate(() => {
        const decrypt = crypto.subtle.decrypt;
        crypto.subtle.decrypt = async function (...args) {
          await new Promise(resolve => { window.resumeVaultDecryption = resolve; });
          return decrypt.apply(this, args);
        };
        window.restoreVaultDecrypt = () => { crypto.subtle.decrypt = decrypt; };
      });
      await page.getByRole('button', { name: 'Authenticate and open' }).click();
      await page.waitForFunction(() => typeof window.resumeVaultDecryption === 'function');
    }
    removePackageTab.once('dialog', dialog => dialog.accept());
    await removePackageTab.getByRole('button', { name: 'Remove Imported example' }).click();
    await removePackageTab.locator('#vault-status').getByText('Package removed.').waitFor();
    await removePackageTab.close();
    if (duringAuthentication) {
      await page.evaluate(() => {
        window.resumeVaultDecryption();
        window.restoreVaultDecrypt();
      });
    } else {
      await page.getByRole('button', { name: 'Authenticate and open' }).click();
    }
    await page.locator('#receive-status').getByText(/package was removed from the Vault/).waitFor();
    assert.equal(await page.locator('#receive-files li').count(), 0);
    assert.equal(await page.locator('#receive-secret').inputValue(), '');
    assert.equal(await page.locator('#receive-metadata').textContent(), '');
  }
  await page.locator('#receive-secret').fill('');
  await page.evaluate(packageText => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([packageText], 'sample.aesx', { type: 'application/octet-stream' }));
    document.querySelector('#receive-file-label').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, sample);
  await page.locator('#receive-metadata').getByText(/Unverified header: AESX v1, AES-128-GCM, key unlock/).waitFor();
  await page.evaluate(() => {
    const original = File.prototype.text;
    window.receiveFileReads = 0;
    File.prototype.text = function () { window.receiveFileReads++; return original.call(this); };
    window.restoreReceiveFileText = () => { File.prototype.text = original; };
  });
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  assert.equal(await page.locator('#receive-status').innerText(), 'Enter the package key or password.');
  assert.equal(await page.locator('#receive-secret').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#receive-secret').evaluate(element => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => window.receiveFileReads), 0);
  await page.locator('#receive-secret').fill('x'.repeat(1025));
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  assert.equal(await page.locator('#receive-status').innerText(), 'Enter a package key or password of at most 1024 characters.');
  assert.equal(await page.locator('#receive-secret').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.evaluate(() => window.receiveFileReads), 0);
  await page.evaluate(() => window.restoreReceiveFileText());
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['a'], 'a.aesx'));
    transfer.items.add(new File(['b'], 'b.aesx'));
    document.querySelector('#receive-file-label').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });
  assert.match(await page.locator('#receive-status').innerText(), /previous selection is unchanged/);
  await page.locator('#receive-secret').fill(sampleKey);
  assert.equal(await page.locator('#receive-secret').getAttribute('aria-invalid'), null);
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.getByRole('button', { name: 'Show text preview for sample.txt' }).waitFor();
  assert.equal(await page.locator('#receive-files pre').isHidden(), true);
  await page.getByRole('button', { name: 'Show text preview for sample.txt' }).click();
  await page.locator('#receive-files pre').getByText('Offline package round trip').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Hide text preview for sample.txt' }).getAttribute('aria-expanded'), 'true');
  await page.getByRole('button', { name: 'Hide text preview for sample.txt' }).click();
  assert.equal(await page.locator('#receive-files pre').textContent(), '');
  await page.evaluate(() => {
    const original = Blob.prototype.text;
    Blob.prototype.text = function () {
      return new Promise(resolve => { window.releaseTextPreview = () => resolve(original.call(this)); });
    };
    window.restoreTextPreview = () => { Blob.prototype.text = original; };
  });
  await page.getByRole('button', { name: 'Show text preview for sample.txt' }).click();
  await page.waitForFunction(() => typeof window.releaseTextPreview === 'function');
  await page.locator('#receive-secret').fill('changed while preview loads');
  await page.evaluate(async () => { await window.releaseTextPreview(); window.restoreTextPreview(); });
  assert.equal(await page.locator('#receive-files li').count(), 0);
  const markupText = '<img src=x onerror="window.previewExecuted=true">';
  const markupPackage = await buildPackage([
    { name: 'untrusted.txt', type: 'text', bytes: new TextEncoder().encode(markupText) },
  ], { mode: 'key', secret: sampleKey });
  await page.locator('#receive-file').setInputFiles({ name: 'untrusted.aesx', buffer: Buffer.from(markupPackage) });
  await page.locator('#receive-secret').fill(sampleKey);
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.getByRole('button', { name: 'Show text preview for untrusted.txt' }).click();
  await page.locator('#receive-files pre').getByText(markupText, { exact: true }).waitFor();
  assert.equal(await page.locator('#receive-files pre').textContent(), markupText);
  assert.equal(await page.locator('#receive-files pre img').count(), 0);
  assert.equal(await page.evaluate(() => window.previewExecuted === true), false);
  await page.evaluate(() => {
    const original = Blob.prototype.text;
    let delayed = false;
    Blob.prototype.text = function () {
      if (delayed) return original.call(this);
      delayed = true;
      return new Promise(resolve => { window.releaseHeaderRead = () => { const read = original.call(this); resolve(read); return read; }; });
    };
    window.restoreBlobText = () => { Blob.prototype.text = original; };
  });
  await page.locator('#receive-file').setInputFiles({ name: 'sample.aesx', buffer: Buffer.from(sample) });
  await page.waitForFunction(() => typeof window.releaseHeaderRead === 'function');
  await page.locator('#receive-file').setInputFiles({ name: 'bad.aesx', buffer: Buffer.from('invalid header') });
  await page.locator('#receive-metadata').getByText(/Could not read a supported AESX header/).waitFor();
  await page.evaluate(async () => { await window.releaseHeaderRead(); window.restoreBlobText(); });
  assert.match(await page.locator('#receive-metadata').innerText(), /Could not read a supported AESX header/);
  await page.locator('#receive-file').setInputFiles({ name: 'sample.aesx', buffer: Buffer.from(sample) });
  await page.locator('#receive-metadata').getByText(/Unverified header: AESX v1/).waitFor();
  await page.locator('#receive-secret').fill('0'.repeat(32));
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.locator('#receive-status').getByText(/Could not authenticate/).waitFor();
  assert.equal(await page.locator('#receive-files li').count(), 0);
  await page.locator('#receive-secret').fill(sampleKey);
  await page.evaluate(() => {
    document.querySelector('#receive-form').requestSubmit();
    document.querySelector('#cancel-receive').click();
  });
  await page.locator('#receive-status').getByText('Cancelled; no content was opened.').waitFor();
  assert.equal(await page.locator('#receive-files li').count(), 0);
  assert.equal(await page.locator('#cancel-receive').isDisabled(), true);
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.getByRole('button', { name: 'Show text preview for sample.txt' }).click();
  await page.locator('#receive-files pre').getByText('Offline package round trip').waitFor();
  assert.equal(await page.locator('#history-list li').count(), 0);
  await page.locator('#history-count').getByText('No activity summaries are saved on this device.').waitFor();
  await page.getByRole('checkbox', { name: 'Record local activity summaries' }).check();
  await page.locator('#protect-access').selectOption('password');
  await page.locator('#protect-secret').fill('abcxy');
  await page.locator('#protect-secret').blur();
  assert.match(await page.locator('#protect-access-help').innerText(), /short.*offline/);
  assert.doesNotMatch(await page.locator('#protect-access-help').innerText(), /abcxy/);
  await page.locator('#protect-secret').fill('long unique test passphrase');
  await page.locator('#protect-secret').blur();
  assert.match(await page.locator('#protect-access-help').innerText(), /Length alone does not establish/);
  assert.equal(await page.locator('#protect-secret').getAttribute('aria-describedby'), 'protect-access-help protect-status');
  await page.locator('#protect-access').selectOption('generated');
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  await page.locator('#protect-text').fill('Browser AESX example 🌍');
  await page.evaluate(() => {
    document.querySelector('#protect-form').requestSubmit();
    document.querySelector('#cancel-encrypt').click();
  });
  await page.locator('#protect-status').getByText('Cancelled; no package is available.').waitFor();
  assert.equal(await page.locator('#protect-result').isHidden(), true);
  assert.equal(await page.locator('#cancel-encrypt').isDisabled(), true);
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.getByRole('button', { name: 'Download sample package' }).waitFor();
  await page.locator('#history-list').getByText(/Encrypt: Completed/).waitFor();
  assert.match(await page.locator('#history-count').innerText(), /\d+ saved activity summar/);
  assert.doesNotMatch(await page.locator('#history-list').innerText(), /Browser AESX example|0011223344556677/);
  assert.match(await page.locator('#generated-secret').textContent(), /^[0-9A-F]{32}$/);
  const vaultKey = await page.locator('#generated-secret').textContent();
  await page.locator('#vault-label').fill('Local test package');
  await page.getByRole('button', { name: 'Save ciphertext to Vault' }).click();
  await page.locator('#vault-list').getByText(/Local test package/).waitFor();
  await page.locator('#vault-label').fill('A second package');
  await page.evaluate(() => {
    const originalAdd = IDBObjectStore.prototype.add;
    const originalGetAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.add = function (...args) {
      const result = originalAdd.apply(this, args);
      if (this.name === 'packages') {
        IDBObjectStore.prototype.add = originalAdd;
        IDBObjectStore.prototype.getAll = function (...getArgs) {
          if (this.name === 'packages') {
            IDBObjectStore.prototype.getAll = originalGetAll;
            throw new Error('Injected refresh failure after commit');
          }
          return originalGetAll.apply(this, getArgs);
        };
      }
      return result;
    };
    document.querySelector('#vault-save').click();
    document.querySelector('#vault-save').click();
  });
  await page.locator('#vault-status').getByText('Ciphertext was saved, but the Vault could not refresh. Reload before saving again.').waitFor();
  await page.reload();
  await page.locator('#vault-list').getByText(/A second package/).waitFor();
  assert.equal(await page.locator('#vault-list li').count(), 2);
  await page.locator('#vault-sort').selectOption('label');
  assert.match(await page.locator('#vault-list li').first().innerText(), /A second package/);
  const today = await page.evaluate(() => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  });
  await page.locator('#vault-search').fill(today);
  assert.equal(await page.locator('#vault-list li').count(), 2);
  await page.locator('#vault-search').fill('');
  await page.reload();
  await page.locator('#history-list').getByText(/Encrypt: Completed/).waitFor();
  const savedHistoryCount = await page.locator('#history-list li').count();
  assert.match(await page.locator('#history-count').innerText(), new RegExp(`^${savedHistoryCount} saved activity summar`));
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Clear local history' }).click();
  assert.equal(await page.locator('#history-list li').count(), savedHistoryCount);
  await page.evaluate(() => {
    const originalClear = IDBObjectStore.prototype.clear;
    const originalGetAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.clear = function (...args) {
      const request = originalClear.apply(this, args);
      if (this.name === 'history') {
        IDBObjectStore.prototype.clear = originalClear;
        IDBObjectStore.prototype.getAll = function (...getArgs) {
          if (this.name === 'history') {
            IDBObjectStore.prototype.getAll = originalGetAll;
            throw new Error('Injected history refresh failure after commit');
          }
          return originalGetAll.apply(this, getArgs);
        };
      }
      return request;
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Clear local history' }).click();
  await page.locator('#history-status').getByText('Activity summaries were removed, but the list could not refresh. Reload to see the current history.').waitFor();
  await page.reload();
  await page.locator('#history-count').getByText('No activity summaries are saved on this device.').waitFor();
  assert.equal(await page.locator('#history-list li').count(), 0);
  assert.match(await page.locator('#history-count').innerText(), /No activity summaries/);
  await page.getByRole('checkbox', { name: 'Record local activity summaries' }).uncheck();
  await page.locator('#vault-list').getByText(/Local test package/).waitFor();
  await page.locator('#load-recipe').click();
  assert.equal(await page.locator('#key-b').inputValue(), '000102030405060708090A0B0C0D0E0E');
  await page.locator('#remove-recipe').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('hexfield-public-recipes-v1')), null);
  await page.locator('#save-recipe').click();
  await page.locator('#flip-index').fill('126');
  await page.locator('#flip-bit').click();
  await page.locator('#save-recipe').click();
  assert.equal(await page.locator('#saved-recipes option').count(), 2);
  await page.locator('#saved-recipes').selectOption('0');
  await page.locator('#second-recipe').selectOption('1');
  await page.getByRole('button', { name: 'Compare saved recipes' }).click();
  assert.equal(await page.locator('#key-a').inputValue(), '000102030405060708090A0B0C0D0E0E');
  assert.equal(await page.locator('#key-b').inputValue(), '000102030405060708090A0B0C0D0E0D');
  const [recipesDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-report').click(),
  ]);
  const recipesReport = JSON.parse(await readFile(await recipesDownload.path(), 'utf8'));
  assert.deepEqual(recipesReport.comparison, {
    fixture: 'fips-197-aes128-v1', baseline: { target: 'key', bit: 127 }, candidate: { target: 'key', bit: 126 },
  });
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('#clear-recipes').click();
  assert.equal(await page.locator('#saved-recipes option').count(), 2);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#clear-recipes').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('hexfield-public-recipes-v1')), null);
  assert.equal(await page.locator('#clear-recipes').isDisabled(), true);
  assert.deepEqual([...progress.reviewed].sort((a, b) => a - b), [0, 1]);
  assert.match(await academy.locator('#academy-score').innerText(), /2 of 9 topics reviewed.*Best challenge: 9 of 10/);
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  await academy.getByRole('radio', { name: '16', exact: true }).check();
  await academy.getByRole('button', { name: 'Check answer' }).click();
  await academy.getByRole('button', { name: 'Review', exact: true }).click();
  await page.evaluate(() => {
    document.querySelector('#binary-solution').click();
    document.querySelector('#diagnosis-solution').click();
  });
  assert.match(await academy.locator('#binary-result').textContent(), /^Answer:/);
  assert.match(await academy.locator('#diagnosis-result').textContent(), /differs/);
  await academy.getByRole('button', { name: 'Clear progress' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('hexfield-learning-v1')), null);
  assert.match(await academy.locator('#lesson-review').innerText(), /^Try the topic check/);
  assert.match(await academy.locator('#academy-score').innerText(), /0 of 9 topics reviewed/);
  assert.equal(await academy.locator('#score-challenge').isEnabled(), true);
  assert.equal(await academy.locator('#challenge-questions input').first().inputValue(), '');
  assert.equal(await academy.locator('#binary-answer').inputValue(), '');
  assert.equal(await academy.locator('#binary-result').textContent(), '');
  assert.equal(await academy.locator('#diagnosis-answer').inputValue(), '');
  assert.equal(await academy.locator('#diagnosis-result').textContent(), '');
  assert.equal(await academy.locator('#academy-remediation').textContent(), '');
  await academy.getByRole('button', { name: 'Try', exact: true }).click();
  const resetBits = /([01]{8})/.exec(await academy.locator('#binary-question').innerText())[1];
  await academy.locator('#binary-answer').fill(Number.parseInt(resetBits, 2).toString(16).padStart(2, '0'));
  await academy.getByRole('button', { name: 'Check binary conversion' }).click();
  assert.match(await academy.locator('#binary-result').innerText(), /^Correct\./);
  assert.match(await academy.locator('#academy-score').innerText(), /1 of 9 practice tasks solved/);
  assert.equal(await page.locator('#generated-secret').textContent(), '');
  await page.getByRole('button', { name: 'Rename Local test package' }).click();
  await page.getByLabel('New package label').fill(' ');
  await page.getByRole('button', { name: 'Save label' }).click();
  assert.equal(await page.getByLabel('New package label').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.getByLabel('New package label').getAttribute('aria-describedby'), 'vault-status');
  await page.getByRole('button', { name: 'Cancel rename' }).click();
  assert.equal(await page.getByRole('button', { name: 'Rename Local test package' }).evaluate(element => element === document.activeElement), true);
  await page.getByRole('button', { name: 'Rename Local test package' }).click();
  await page.getByLabel('New package label').fill('Renamed package');
  await page.getByRole('button', { name: 'Save label' }).click();
  await page.locator('#vault-list').getByText(/Renamed package/).waitFor();
  await page.evaluate(() => document.querySelector('#receive-secret').setAttribute('aria-invalid', 'true'));
  await page.getByRole('button', { name: 'Open Renamed package in Receive' }).click();
  assert.equal(await page.locator('#receive-secret').getAttribute('aria-invalid'), null);
  assert.match(await page.locator('#receive-source').innerText(), /Renamed package/);
  await page.locator('#receive-metadata').getByText(/Unverified header: AESX v1/).waitFor();
  await page.locator('#receive-secret').fill(vaultKey);
  await page.getByRole('button', { name: 'Authenticate and open' }).click();
  await page.getByRole('button', { name: 'Show text preview for message.txt' }).click();
  assert.match(await page.locator('#receive-files').innerText(), /text\/plain/);
  await page.locator('#receive-files pre').getByText('Browser AESX example 🌍').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Download Renamed package' }).count(), 1);
  await page.getByRole('button', { name: 'Rename Renamed package' }).click();
  await page.getByLabel('New package label').fill('Renamed package final');
  await page.getByRole('button', { name: 'Save label' }).click();
  await page.locator('#receive-source').getByText('Selected Vault package: Renamed package final').waitFor();
  assert.equal(await page.locator('#receive-source').innerText(), 'Selected Vault package: Renamed package final');
  assert.equal(await page.locator('#receive-files pre').innerText(), 'Browser AESX example 🌍');
  await page.locator('#vault-search').fill('no match');
  assert.equal(await page.locator('#vault-list li').count(), 0);
  assert.equal(await page.locator('#vault-count').innerText(), 'No packages match your search.');
  await page.locator('#vault-search').fill('renamed');
  assert.equal(await page.locator('#vault-list li').count(), 1);
  assert.match(await page.locator('#vault-count').innerText(), /^Showing 1 of 2/);
  await page.reload();
  await page.locator('#vault-list').getByText(/Renamed package/).waitFor();
  await page.getByRole('button', { name: 'Rename A second package' }).click();
  await page.getByLabel('New package label').fill('Should not return');
  const concurrentTab = await context.newPage();
  await concurrentTab.goto(page.url());
  await concurrentTab.locator('#vault-list').getByText(/A second package/).waitFor();
  concurrentTab.once('dialog', dialog => dialog.accept());
  await concurrentTab.getByRole('button', { name: 'Remove A second package' }).click();
  await concurrentTab.locator('#vault-status').getByText('Package removed.').waitFor();
  await concurrentTab.close();
  await page.getByRole('button', { name: 'Save label' }).click();
  await page.locator('#vault-status').getByText('This package no longer exists in the Vault.').waitFor();
  assert.equal(await page.locator('#vault-list').getByText('Should not return').count(), 0);
  assert.equal(await page.locator('#vault-list li').count(), 1);
  assert.equal(await page.locator('#vault-search').evaluate(element => element === document.activeElement), true);
  // A committed no-op rename must invalidate Receive even if the refresh fails.
  const savedVaultRecord = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction('packages').objectStore('packages').getAll();
      request.onsuccess = () => resolve(request.result[0]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return { ...record, encrypted: Array.from(new Uint8Array(await record.encrypted.arrayBuffer())) };
  });
  await page.getByRole('button', { name: 'Open Renamed package final in Receive' }).click();
  await page.getByRole('button', { name: 'Rename Renamed package final' }).click();
  await page.getByLabel('New package label').fill('Stale rename');
  const removalTab = await context.newPage();
  await removalTab.goto(page.url());
  await removalTab.locator('#vault-list').getByText(/Renamed package final/).waitFor();
  removalTab.once('dialog', dialog => dialog.accept());
  await removalTab.getByRole('button', { name: 'Remove Renamed package final' }).click();
  await removalTab.locator('#vault-status').getByText('Package removed.').waitFor();
  await removalTab.close();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (...args) {
      if (this.name === 'packages') {
        IDBObjectStore.prototype.getAll = original;
        throw new Error('Injected refresh failure');
      }
      return original.apply(this, args);
    };
  });
  await page.getByRole('button', { name: 'Save label' }).click();
  await page.locator('#vault-status').getByText(/Label update finished, but the Vault could not refresh/).waitFor();
  assert.match(await page.locator('#receive-source').innerText(), /Choose a package/);
  assert.equal(await page.locator('#receive-metadata').textContent(), '');
  assert.equal(await page.locator('#receive-files').textContent(), '');
  await page.evaluate(async record => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('packages', 'readwrite');
      tx.objectStore('packages').add({ ...record, encrypted: new Blob([new Uint8Array(record.encrypted)]) });
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, savedVaultRecord);
  await page.reload();
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('packages', 'readwrite');
      tx.objectStore('packages').add({ id: 'abort-test', label: 'Abort test', createdAt: Date.now(), encrypted: new Blob(['sample']) });
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page.locator('#vault-list').getByText(/Abort test/).waitFor();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.delete;
    let count = 0;
    IDBObjectStore.prototype.delete = function (...args) {
      if (this.name === 'packages' && ++count === 2) {
        IDBObjectStore.prototype.delete = original;
        throw new Error('Injected failure after a queued delete');
      }
      return original.apply(this, args);
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Clear saved packages' }).click();
  await page.locator('#vault-status').getByText('Could not clear saved packages.').waitFor();
  await page.reload();
  await page.locator('#vault-list').getByText(/Abort test/).waitFor();
  assert.equal(await page.locator('#vault-list li').count(), 2);
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const originalConfirm = window.confirm;
    window.confirm = () => {
      window.confirm = originalConfirm;
      const tx = db.transaction('packages', 'readwrite');
      tx.objectStore('packages').add({ id: 'concurrent-save', label: 'Concurrent save', createdAt: Date.now(), encrypted: new Blob(['sample']) });
      tx.oncomplete = () => db.close();
      return true;
    };
  });
  await page.getByRole('button', { name: 'Clear saved packages' }).click();
  await page.locator('#vault-status').getByText('Saved packages removed.').waitFor();
  await page.locator('#vault-list').getByText(/Concurrent save/).waitFor();
  assert.equal(await page.locator('#vault-list li').count(), 1);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove Concurrent save' }).click();
  await page.locator('#vault-status').getByText('Package removed.').waitFor();
  assert.equal(await page.locator('#vault-list li').count(), 0);
  assert.equal(await page.locator('#receive-files li').count(), 0);
  assert.match(await page.locator('#receive-source').innerText(), /Choose a package/);
  assert.equal(await page.locator('#receive-metadata').innerText(), '');
  await page.locator('#protect-kind').selectOption('files');
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array([1, 2, 3])], 'keep.bin'));
    transfer.items.add(new File([new Uint8Array([9])], 'discard.bin'));
    document.querySelector('#protect-file-label').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });
  assert.match(await page.locator('#selected-files').innerText(), /keep\.bin/);
  assert.match(await page.locator('#selected-files').innerText(), /discard\.bin/);
  await page.evaluate(() => {
    const event = new DragEvent('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: {
      files: [new File(['x'], 'folder')],
      items: [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }],
    } });
    document.querySelector('#protect-file-label').dispatchEvent(event);
  });
  assert.match(await page.locator('#protect-status').innerText(), /previous selection is unchanged/);
  assert.equal(await page.locator('#selected-files .selected-file').count(), 2);
  await page.locator('#protect-access').selectOption('key');
  await page.locator('#protect-secret').fill('invalid');
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    window.fileReadCount = 0;
    File.prototype.arrayBuffer = function () { window.fileReadCount++; return original.call(this); };
    window.restoreFileRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText('Enter a 32-digit hexadecimal key.').waitFor();
  assert.equal(await page.locator('#protect-secret').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#protect-secret').evaluate(element => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => window.fileReadCount), 0);
  await page.locator('#protect-access').selectOption('password');
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  await page.locator('#protect-secret').fill('');
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText('Enter a password up to 1024 characters.').waitFor();
  assert.equal(await page.evaluate(() => window.fileReadCount), 0);
  await page.locator('#protect-secret').fill('x'.repeat(1025));
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText('Enter a password up to 1024 characters.').waitFor();
  assert.equal(await page.evaluate(() => window.fileReadCount), 0);
  await page.evaluate(() => window.restoreFileRead());
  await page.locator('#protect-access').selectOption('generated');
  assert.equal(await page.locator('#protect-secret').getAttribute('aria-invalid'), null);
  await page.getByRole('button', { name: 'Remove selected file discard.bin' }).click();
  assert.equal(await page.locator('#selected-files .selected-file').count(), 1);
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText('1 sample package(s) encrypted.').waitFor();
  const combinedKey = await page.locator('#generated-secret').textContent();
  await page.locator('#generated-key summary').click();
  await page.evaluate(() => {
    window.generatedCopies = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.generatedCopies.push(value); } } });
  });
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Copy generated key' }).click();
  assert.deepEqual(await page.evaluate(() => window.generatedCopies), []);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Copy generated key' }).click();
  await page.locator('#protect-status').getByText('Generated key copied. Protect your clipboard.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.generatedCopies), [combinedKey]);
  await page.evaluate(() => { delete navigator.clipboard; });
  const [combinedFile] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download sample package' }).click(),
  ]);
  const combinedEntries = await openPackage(await readFile(await combinedFile.path(), 'utf8'), combinedKey);
  assert.equal(combinedEntries.length, 1);
  assert.equal(combinedEntries[0].name, 'keep.bin');
  assert.deepEqual([...combinedEntries[0].bytes], [1, 2, 3]);
  await page.locator('#protect-batch').selectOption('separate');
  await page.locator('#protect-files').setInputFiles([
    { name: 'first.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3]) },
    { name: 'second.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([255, 0]) },
  ]);
  await page.locator('#protect-access').selectOption('password');
  await page.locator('#protect-secret').fill('test password for cancellation');
  await page.evaluate(() => new Promise((resolve, reject) => {
    const status = document.querySelector('#protect-status');
    const timer = setTimeout(() => { observer.disconnect(); reject(new Error('Second batch item did not start')); }, 10000);
    const observer = new MutationObserver(() => {
      if (status.textContent === 'Encrypting file 2 of 2.') {
        observer.disconnect();
        clearTimeout(timer);
        document.querySelector('#cancel-encrypt').click();
        resolve();
      }
    });
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    document.querySelector('#protect-form').requestSubmit();
  }));
  await page.locator('#protect-status').getByText('Cancelled; no package is available.').waitFor();
  assert.equal(await page.locator('#protect-result').isHidden(), true);
  await page.locator('#protect-access').selectOption('generated');
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    window.batchReads = [];
    let failed = false;
    File.prototype.arrayBuffer = function () {
      window.batchReads.push(this.name);
      if (this.name === 'second.bin' && !failed) { failed = true; return Promise.reject(new Error('Simulated read failure')); }
      return original.call(this);
    };
    window.restoreBatchRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText('Could not encrypt file 2 of 2. No packages are available yet. Retry this file, or change the selection and start again.').waitFor();
  assert.equal(await page.locator('#protect-result').isHidden(), true);
  assert.deepEqual(await page.locator('#batch-file-status li').allTextContents(), ['File 1: Encrypted', 'File 2: Failed']);
  await page.getByRole('button', { name: 'Retry failed file' }).click();
  await page.locator('#protect-status').getByText('2 sample package(s) encrypted.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.batchReads), ['first.bin', 'second.bin', 'second.bin']);
  assert.deepEqual(await page.locator('#batch-file-status li').allTextContents(), ['File 1: Encrypted', 'File 2: Encrypted']);
  assert.equal(await page.getByRole('button', { name: 'Retry failed file' }).isHidden(), true);
  await page.evaluate(() => window.restoreBatchRead());
  const firstKey = await page.locator('#generated-secret').textContent();
  await page.locator('#generated-key summary').click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: () => new Promise(resolve => { window.releaseGeneratedCopy = resolve; }),
    } });
  });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Copy generated key' }).click();
  await page.waitForFunction(() => typeof window.releaseGeneratedCopy === 'function');
  await page.locator('#package-choice').selectOption('1');
  await page.evaluate(() => { window.releaseGeneratedCopy(); delete navigator.clipboard; });
  assert.equal(await page.locator('#protect-status').innerText(), '2 sample package(s) encrypted.');
  const secondKey = await page.locator('#generated-secret').textContent();
  assert.notEqual(firstKey, secondKey);
  const [savedFile] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download sample package' }).click(),
  ]);
  const [secondEntry] = await openPackage(await readFile(await savedFile.path(), 'utf8'), secondKey);
  assert.equal(secondEntry.name, 'second.bin');
  assert.deepEqual([...secondEntry.bytes], [255, 0]);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    let attempt = 0;
    File.prototype.arrayBuffer = function () {
      if (this.name !== 'second.bin') return original.call(this);
      if (++attempt === 1) return Promise.reject(new Error('Simulated batch failure'));
      return new Promise(resolve => { window.releaseBatchRetry = () => resolve(original.call(this)); });
    };
    window.restoreRetryRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText(/Could not encrypt file 2 of 2/).waitFor();
  await page.getByRole('button', { name: 'Retry failed file' }).click();
  await page.waitForFunction(() => typeof window.releaseBatchRetry === 'function');
  await page.getByRole('button', { name: 'Cancel encryption' }).click();
  await page.evaluate(async () => { await window.releaseBatchRetry(); window.restoreRetryRead(); });
  await page.locator('#protect-status').getByText('Cancelled; no package is available.').waitFor();
  assert.equal(await page.locator('#protect-result').isHidden(), true);
  assert.equal(await page.getByRole('button', { name: 'Retry failed file' }).isHidden(), true);
  assert.equal(await page.locator('#batch-file-status li').count(), 0);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      if (this.name === 'second.bin') return Promise.reject(new Error('Simulated batch failure'));
      return original.call(this);
    };
    window.restoreRetryRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText(/Could not encrypt file 2 of 2/).waitFor();
  await page.evaluate(() => { document.querySelector('#protect-batch').value = 'combined'; });
  await page.getByRole('button', { name: 'Retry failed file' }).click();
  assert.match(await page.locator('#protect-status').innerText(), /inputs changed/i);
  assert.equal(await page.getByRole('button', { name: 'Retry failed file' }).isHidden(), true);
  assert.equal(await page.locator('#protect-result').isHidden(), true);
  await page.evaluate(() => window.restoreRetryRead());
  await page.locator('#protect-batch').selectOption('separate');
  await page.locator('#protect-access').selectOption('key');
  await page.locator('#protect-secret').fill(sampleKey);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    let failed = false;
    File.prototype.arrayBuffer = function () {
      if (this.name === 'second.bin' && !failed) { failed = true; return Promise.reject(new Error('Simulated batch failure')); }
      return original.call(this);
    };
    window.restoreRetryRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText(/Could not encrypt file 2 of 2/).waitFor();
  await page.getByRole('button', { name: 'Retry failed file' }).click();
  await page.locator('#protect-status').getByText('2 sample package(s) encrypted.').waitFor();
  await page.evaluate(() => window.restoreRetryRead());
  for (const [index, expectedName, expectedBytes] of [['0', 'first.bin', [1, 2, 3]], ['1', 'second.bin', [255, 0]]]) {
    await page.locator('#package-choice').selectOption(index);
    const [downloaded] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download sample package' }).click()]);
    const [restored] = await openPackage(await readFile(await downloaded.path(), 'utf8'), sampleKey);
    assert.equal(restored.name, expectedName);
    assert.deepEqual([...restored.bytes], expectedBytes);
  }
  await page.locator('#protect-files').setInputFiles([
    { name: 'first.bin', buffer: Buffer.from([1]) },
    { name: 'second.bin', buffer: Buffer.from([2]) },
    { name: 'third.bin', buffer: Buffer.from([3]) },
  ]);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    window.threeBatchReads = [];
    let failed = false;
    File.prototype.arrayBuffer = function () {
      window.threeBatchReads.push(this.name);
      if (this.name === 'second.bin' && !failed) { failed = true; return Promise.reject(new Error('Simulated batch failure')); }
      return original.call(this);
    };
    window.restoreRetryRead = () => { File.prototype.arrayBuffer = original; };
  });
  await page.getByRole('button', { name: 'Encrypt package' }).click();
  await page.locator('#protect-status').getByText(/Could not encrypt file 2 of 3/).waitFor();
  assert.deepEqual(await page.locator('#batch-file-status li').allTextContents(), ['File 1: Encrypted', 'File 2: Failed', 'File 3: Waiting']);
  await page.getByRole('button', { name: 'Retry failed file' }).click();
  await page.locator('#protect-status').getByText('3 sample package(s) encrypted.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.threeBatchReads), ['first.bin', 'second.bin', 'second.bin', 'third.bin']);
  await page.evaluate(() => window.restoreRetryRead());
  await page.locator('#package-choice').selectOption('2');
  const [thirdPackage] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download sample package' }).click()]);
  const [thirdEntry] = await openPackage(await readFile(await thirdPackage.path(), 'utf8'), sampleKey);
  assert.equal(thirdEntry.name, 'third.bin');
  assert.deepEqual([...thirdEntry.bytes], [3]);
  await page.locator('#import-local-key').fill('bad');
  await page.getByRole('button', { name: 'Import unlock key' }).click();
  assert.equal(await page.locator('#import-local-key').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#import-local-key').evaluate(element => element === document.activeElement), true);
  await page.locator('#import-local-key').fill('abcdef0123456789abcdef0123456789');
  await page.getByRole('button', { name: 'Import unlock key' }).click();
  assert.equal(await page.locator('#import-local-key').inputValue(), '');
  assert.equal(await page.locator('#local-key-value').textContent(), 'ABCDEF0123456789ABCDEF0123456789');
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('ABCDEF0123456789ABCDEF0123456789')), false);
  await page.getByText('Reveal unlock key', { exact: true }).click();
  await page.evaluate(() => {
    window.copiedKeys = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedKeys.push(value); } } });
  });
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Copy unlock key' }).click();
  assert.deepEqual(await page.evaluate(() => window.copiedKeys), []);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Copy unlock key' }).click();
  await page.locator('#key-center-status').getByText('Unlock key copied. Protect your clipboard.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.copiedKeys), ['ABCDEF0123456789ABCDEF0123456789']);
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('Clipboard unavailable'); }; });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Copy unlock key' }).click();
  await page.locator('#key-center-status').getByText(/Clipboard access is unavailable/).waitFor();
  await page.evaluate(() => { delete navigator.clipboard; });
  await page.getByRole('button', { name: 'Use key for encryption' }).click();
  assert.equal(await page.locator('#protect-secret').inputValue(), 'ABCDEF0123456789ABCDEF0123456789');
  await page.getByRole('button', { name: 'Clear unlock key' }).click();
  assert.equal(await page.locator('#local-key-value').textContent(), '');
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  assert.equal(await page.locator('#make-local-key').evaluate(element => element === document.activeElement), true);
  await page.getByRole('button', { name: 'Generate unlock key' }).click();
  await page.getByText('Reveal unlock key', { exact: true }).click();
  const localKey = await page.locator('#local-key-value').textContent();
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  assert.equal(await page.locator('#protected-key-label').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#protected-key-label').evaluate(element => element === document.activeElement), true);
  await page.locator('#protected-key-label').fill('Test protected key');
  assert.equal(await page.locator('#protected-key-label').getAttribute('aria-invalid'), null);
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  assert.equal(await page.locator('#protected-key-password').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#protected-key-password').evaluate(element => element === document.activeElement), true);
  await page.locator('#protected-key-password').fill('x'.repeat(1025));
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  assert.equal(await page.locator('#protected-key-password').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#protected-key-list option').count(), 0);
  await page.locator('#protected-key-password').fill('local test password');
  assert.equal(await page.locator('#protected-key-password').getAttribute('aria-invalid'), null);
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  await page.locator('#key-center-status').getByText('Protected key saved on this device.').waitFor();
  const savedKey = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexfield-vault');
    request.onsuccess = () => {
      const query = request.result.transaction('protectedKeys').objectStore('protectedKeys').getAll();
      query.onsuccess = () => resolve(query.result);
      query.onerror = () => reject(query.error);
    };
    request.onerror = () => reject(request.error);
  }));
  assert.equal(savedKey.length, 1);
  assert.equal(JSON.stringify(savedKey).includes(localKey), false);
  assert.equal(JSON.stringify(savedKey).includes('local test password'), false);
  await page.reload();
  await page.locator('#protected-key-list').getByRole('option', { name: 'Test protected key' }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#local-key-value').textContent(), '');
  await page.getByRole('button', { name: 'Clear unlock key' }).click();
  await page.getByRole('button', { name: 'Unlock selected key' }).click();
  assert.equal(await page.locator('#protected-key-unlock').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#protected-key-unlock').evaluate(element => element === document.activeElement), true);
  await page.locator('#protected-key-unlock').fill('wrong password');
  assert.equal(await page.locator('#protected-key-unlock').getAttribute('aria-invalid'), null);
  await page.getByRole('button', { name: 'Unlock selected key' }).click();
  await page.locator('#key-center-status').getByText(/Could not unlock/).waitFor();
  assert.equal(await page.locator('#local-key-value').textContent(), '');
  await page.locator('#protected-key-unlock').fill('local test password');
  await page.getByRole('button', { name: 'Unlock selected key' }).click();
  await page.locator('#key-center-status').getByText('Protected key unlocked for this page.').waitFor();
  assert.equal(await page.locator('#local-key-value').textContent(), localKey);
  await page.getByText('Reveal unlock key', { exact: true }).click();
  await page.getByRole('button', { name: 'Use key for encryption' }).click();
  assert.equal(await page.locator('#protect-secret').inputValue(), localKey);
  await page.getByRole('button', { name: 'Clear unlock key' }).click();
  assert.equal(await page.locator('#protect-secret').inputValue(), '');
  await page.locator('#protected-key-unlock').fill('local test password');
  await page.evaluate(() => {
    const original = crypto.subtle.decrypt.bind(crypto.subtle);
    crypto.subtle.decrypt = async (...args) => {
      const result = await original(...args);
      await new Promise(resolve => { window.releaseProtectedDecrypt = resolve; });
      return result;
    };
  });
  await page.getByRole('button', { name: 'Unlock selected key' }).click();
  await page.waitForFunction(() => typeof window.releaseProtectedDecrypt === 'function');
  const removalDuringUnlock = await context.newPage();
  await removalDuringUnlock.goto(page.url());
  await removalDuringUnlock.locator('#protected-key-list').getByRole('option', { name: 'Test protected key' }).waitFor({ state: 'attached' });
  removalDuringUnlock.once('dialog', dialog => dialog.accept());
  await removalDuringUnlock.getByRole('button', { name: 'Remove selected key' }).click();
  await removalDuringUnlock.locator('#key-center-status').getByText('Protected key removed.').waitFor();
  await removalDuringUnlock.close();
  await page.evaluate(() => { window.releaseProtectedDecrypt(); delete crypto.subtle.decrypt; });
  await page.locator('#key-center-status').getByText('This protected key changed or was removed while unlocking. Select a saved key and try again.').waitFor();
  assert.equal(await page.locator('#local-key-value').textContent(), '');
  assert.equal(await page.locator('#protected-key-list option').count(), 0);
  await page.getByRole('button', { name: 'Generate unlock key' }).click();
  await page.locator('#protected-key-label').fill('Test protected key');
  await page.locator('#protected-key-password').fill('local test password');
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  await page.locator('#key-center-status').getByText('Protected key saved on this device.').waitFor();
  await page.locator('#privacy-help summary').click();
  assert.match(await page.locator('#privacy-help').innerText(), /labels remain visible/);
  assert.match(await page.locator('#privacy-help').innerText(), /Downloaded files/);
  await page.addScriptTag({ content: axe.source });
  const expandedAccessibility = await page.evaluate(() => window.axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  }));
  assert.deepEqual(expandedAccessibility.violations.map(({ id, nodes }) => ({
    id, targets: nodes.map(node => node.target),
  })), []);
  page.once('dialog', dialog => { assert.match(dialog.message(), /Without another copy of the unlock key/); return dialog.accept(); });
  await page.getByRole('button', { name: 'Remove selected key' }).click();
  await page.locator('#key-center-status').getByText('Protected key removed.').waitFor();
  assert.equal(await page.locator('#protected-key-list option').count(), 0);
  await page.getByRole('button', { name: 'Generate unlock key' }).click();
  await page.locator('#protected-key-label').fill('Another key');
  await page.locator('#protected-key-password').fill('second local password');
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  await page.locator('#key-center-status').getByText('Protected key saved on this device.').waitFor();
  page.once('dialog', dialog => { assert.match(dialog.message(), /cannot be opened without another copy/); return dialog.dismiss(); });
  await page.getByRole('button', { name: 'Remove all protected keys' }).click();
  assert.equal(await page.locator('#protected-key-list option').count(), 1);
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hexfield-vault', 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const originalConfirm = window.confirm;
    window.confirm = () => {
      window.confirm = originalConfirm;
      const tx = db.transaction('protectedKeys', 'readwrite');
      tx.objectStore('protectedKeys').add({ id: 'concurrent-protected', label: 'Concurrent protected key', wrapped: 'sample' });
      tx.oncomplete = () => db.close();
      return true;
    };
  });
  await page.getByRole('button', { name: 'Remove all protected keys' }).click();
  await page.locator('#key-center-status').getByText('Protected keys removed.').waitFor();
  await page.locator('#protected-key-list').getByRole('option', { name: 'Concurrent protected key' }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#protected-key-list option').count(), 1);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove selected key' }).click();
  await page.locator('#key-center-status').getByText('Protected key removed.').waitFor();
  assert.equal(await page.locator('#protected-key-list option').count(), 0);
  await page.locator('#protected-key-label').fill('Concurrent edit test');
  await page.locator('#protected-key-password').fill('original password');
  await page.evaluate(() => {
    const originalAdd = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const result = originalAdd.apply(this, args);
      if (this.name === 'protectedKeys') {
        IDBObjectStore.prototype.add = originalAdd;
        const input = document.querySelector('#protected-key-password');
        input.value = 'newly entered password';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return result;
    };
  });
  await page.getByRole('button', { name: 'Save protected key locally' }).click();
  await page.locator('#protected-key-list').getByRole('option', { name: 'Concurrent edit test' }).waitFor({ state: 'attached' });
  await page.waitForFunction(() => !document.querySelector('#protected-key-form button[type="submit"]').disabled);
  assert.equal(await page.locator('#protected-key-password').inputValue(), 'newly entered password');
  const keyRemovalTab = await context.newPage();
  await keyRemovalTab.goto(page.url());
  await keyRemovalTab.locator('#protected-key-list').getByRole('option', { name: 'Concurrent edit test' }).waitFor({ state: 'attached' });
  keyRemovalTab.once('dialog', dialog => dialog.accept());
  await keyRemovalTab.getByRole('button', { name: 'Remove selected key' }).click();
  await keyRemovalTab.locator('#key-center-status').getByText('Protected key removed.').waitFor();
  await keyRemovalTab.close();
  await page.getByRole('button', { name: 'Clear unlock key' }).click();
  await page.locator('#protected-key-unlock').fill('original password');
  await page.getByRole('button', { name: 'Unlock selected key' }).click();
  await page.locator('#key-center-status').getByText('This protected key was removed in another tab. Select another saved key.').waitFor();
  assert.equal(await page.locator('#local-key-value').textContent(), '');
  assert.equal(await page.locator('#protected-key-list option').count(), 0);
  assert.match(await page.locator('#connectivity').innerText(), /^Offline/);
  if (process.env.HEXFIELD_BENCHMARK === '1') {
    const cdp = await context.newCDPSession(page);
    const native = process.env.HEXFIELD_NATIVE_MEMORY === '1'
      ? await (await import('./windows-browser-memory.mjs')).openWindowsBrowserMemory(browser) : null;
    const runs = [];
    try {
      for (const scenario of [
        { mode: 'key', sizesMiB: [25] },
        { mode: 'key', sizesMiB: [5, 5, 5, 5, 5] },
        { mode: 'password', sizesMiB: [1] },
        { mode: 'password', sizesMiB: [25] },
      ]) {
        await cdp.send('HeapProfiler.collectGarbage');
        const expectedProcesses = await native?.prepare();
        const nativeBaseline = await native?.sample();
        const nativeSamples = [];
        const baseline = await cdp.send('Runtime.getHeapUsage');
        let peak = baseline.usedSize + baseline.backingStorageSize;
        let samples = 0;
        let finished = false;
        const sampler = (async () => {
          while (!finished) {
            const [usage, nativeUsage] = await Promise.all([cdp.send('Runtime.getHeapUsage'), native?.sample()]);
            if (nativeUsage) nativeSamples.push(nativeUsage);
            peak = Math.max(peak, usage.usedSize + usage.backingStorageSize);
            samples++;
            await delay(20);
          }
        })();
        let timing;
        try {
          timing = await page.evaluate(async ({ mode, sizesMiB, secret }) => {
            const { buildPackage, openPackage } = await import('/src/aesx-draft.js');
            const entries = sizesMiB.map((size, index) => {
              const bytes = new Uint8Array(size * 1024 * 1024);
              bytes.fill(index + 1);
              return { name: 'benchmark-' + index + '.bin', type: 'file', bytes: new Blob([bytes]) };
            });
            const started = performance.now();
            const serialized = await buildPackage(entries, { mode, secret });
            const sealMs = performance.now() - started;
            await new Promise(resolve => setTimeout(resolve, 60));
            const opening = performance.now();
            const restored = await openPackage(serialized, secret);
            const openMs = performance.now() - opening;
            await new Promise(resolve => setTimeout(resolve, 60));
            return {
              inputBytes: entries.reduce((sum, entry) => sum + entry.bytes.size, 0),
              packageCharacters: serialized.length,
              sealMs: Math.round(sealMs), openMs: Math.round(openMs),
              exact: restored.length === entries.length && restored.every((entry, index) =>
                entry.name === entries[index].name && entry.bytes.length === entries[index].bytes.size
                && entry.bytes.every(byte => byte === index + 1)),
            };
          }, { ...scenario, secret: scenario.mode === 'key' ? sampleKey : 'synthetic benchmark passphrase' });
        } finally {
          finished = true;
          await sampler;
        }
        assert.equal(timing.exact, true);
        const run = { ...scenario, ...timing, samples, sampledPeakDeltaBytes: peak - baseline.usedSize - baseline.backingStorageSize };
        if (nativeBaseline) {
          const snapshots = [nativeBaseline, ...nativeSamples];
          const maxWorkingSet = Math.max(...snapshots.map(sample => sample.workingSetBytes));
          const maxPrivate = Math.max(...snapshots.map(sample => sample.privateBytes));
          run.native = {
            expectedProcesses,
            minimumObservedProcesses: Math.min(...snapshots.map(sample => sample.processCount)),
            samples: snapshots.length,
            largestSampleGapMs: Math.max(0, ...snapshots.slice(1).map((sample, index) => sample.sampledAt - snapshots[index].sampledAt)),
            baselineWorkingSetBytes: nativeBaseline.workingSetBytes,
            sampledPeakWorkingSetBytes: maxWorkingSet,
            baselinePrivateBytes: nativeBaseline.privateBytes,
            sampledPeakPrivateBytes: maxPrivate,
          };
        }
        runs.push(run);
      }
    } finally {
      await native?.close();
      await cdp.detach();
    }
    const report = {
      browser: browser.version(),
      metric: 'Sampled V8 used heap plus backing storage delta',
      nativeMetric: native ? 'Windows counters summed across CDP browser-session PIDs. Working set includes shared pages. Private bytes measure committed private memory.' : null,
      v8OldSpaceLimitMiB: heapLimitMiB ? Number(heapLimitMiB) : null,
      hostMemoryBytes: totalmem(),
      runs,
    };
    console.log('AESX validation benchmark:', JSON.stringify(report));
    if (process.env.HEXFIELD_BENCHMARK_REPORT) {
      await writeFile(process.env.HEXFIELD_BENCHMARK_REPORT, JSON.stringify(report, null, 2) + '\n');
    }
  }
  const migrationContext = await allToolsContext();
  const migrationPage = await migrationContext.newPage();
  await migrationPage.route('**/migration-seed', route => route.fulfill({
    status: 200, contentType: 'text/html', body: '<!doctype html><title>Migration seed</title>',
  }));
  await migrationPage.goto(origin + '/migration-seed');
  await migrationPage.evaluate(async () => {
    const oldCache = await caches.open('hexfield-shell-v54');
    await oldCache.put('/old-shell', new Response('old'));
    const unrelated = await caches.open('unrelated-test-cache');
    await unrelated.put('/unrelated', new Response('unrelated'));
  });
  await migrationPage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexfield-vault', 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('packages', { keyPath: 'id' });
      request.result.createObjectStore('protectedKeys', { keyPath: 'id' });
      request.transaction.objectStore('packages').add({ id: 'old-package', label: 'Existing package', createdAt: 0, encrypted: 'ciphertext' });
      request.transaction.objectStore('protectedKeys').add({ id: 'old-key', label: 'Existing key', wrapped: 'protected' });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  }));
  await migrationPage.goto(origin + '/');
  await migrationPage.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await migrationPage.waitForFunction(async () => !(await caches.keys()).includes('hexfield-shell-v54'));
  const migratedCaches = await migrationPage.evaluate(() => caches.keys());
  assert.equal(migratedCaches.includes('hexfield-shell-v54'), false);
  assert.equal(migratedCaches.includes('hexfield-shell-v55'), true);
  assert.equal(migratedCaches.includes('unrelated-test-cache'), true);
  await migrationPage.locator('#vault-list').getByText(/Existing package/).waitFor();
  await migrationPage.locator('#protected-key-list').getByRole('option', { name: 'Existing key' }).waitFor({ state: 'attached' });
  assert.equal(await migrationPage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexfield-vault');
    request.onsuccess = () => { const db = request.result; resolve(db.version === 3 && db.objectStoreNames.contains('history')); db.close(); };
    request.onerror = () => reject(request.error);
  })), true);
  await migrationContext.close();
  const remediationContext = await allToolsContext();
  const remediationPage = await remediationContext.newPage();
  await remediationPage.goto(origin + '/');
  await remediationPage.evaluate(() => localStorage.setItem('hexfield-learning-v1', JSON.stringify({
    enabled: true, completed: [], reviewed: [], practiced: [], practiceAttempts: [], hintUses: [], challengeBest: 8, lastChallengeMisses: [8, 9],
  })));
  await remediationPage.reload();
  assert.equal(await remediationPage.locator('#academy-remediation a').count(), 2);
  assert.equal(await remediationPage.getByRole('checkbox', { name: 'Save lesson progress on this device' }).count(), 0);
  const preferencesTab = await remediationContext.newPage();
  await remediationPage.locator('#history-enabled').check();
  await preferencesTab.goto(origin + '/#vault');
  await preferencesTab.locator('#vault-view').selectOption('history');
  assert.equal(await preferencesTab.locator('#vault-packages').isHidden(), true);
  await preferencesTab.locator('#history-enabled').uncheck();
  await remediationPage.locator('#history-status').getByText('Activity summaries are off.').waitFor();
  await remediationPage.locator('#protect-text').fill('No activity should be recorded');
  await remediationPage.getByRole('button', { name: 'Encrypt package' }).click();
  await remediationPage.locator('#protect-status').getByText(/package\(s\) encrypted/).waitFor();
  await preferencesTab.getByRole('button', { name: 'Clear progress' }).click();
  await remediationPage.locator('#progress-status').getByText(/removed in another tab/).waitFor();
  assert.equal(await remediationPage.locator('#academy-remediation a').count(), 0);
  await preferencesTab.close();
  await remediationPage.reload();
  assert.equal(await remediationPage.locator('#history-list li').count(), 0);
  await remediationPage.getByRole('button', { name: 'Clear progress' }).click();
  assert.equal(await remediationPage.locator('#academy-remediation').textContent(), '');
  assert.equal(await remediationPage.evaluate(() => localStorage.getItem('hexfield-learning-v1')), null);
  await remediationPage.locator('#lesson-list button').nth(8).click();
  await remediationPage.getByRole('button', { name: 'Review', exact: true }).click();
  assert.equal(await remediationPage.locator('#lesson-next').isHidden(), true);
  await remediationPage.getByRole('link', { name: 'Go to mastery challenge' }).click();
  assert.equal(await remediationPage.locator('#mastery-challenge h3').evaluate(element => element === document.activeElement), true);
  await remediationPage.evaluate(() => localStorage.setItem('hexfield-learning-v1', JSON.stringify({ enabled: true, lastChallengeMisses: [10] })));
  await remediationPage.reload();
  assert.equal(await remediationPage.locator('#academy-remediation').textContent(), '');
  await remediationContext.close();
  const unavailableContext = await allToolsContext();
  await unavailableContext.addInitScript(() => {
    navigator.serviceWorker.register = () => Promise.reject(new Error('Simulated registration failure'));
  });
  const unavailablePage = await unavailableContext.newPage();
  await unavailablePage.goto(origin + '/');
  await unavailablePage.locator('#connectivity').getByText(/Offline support is unavailable/).waitFor();
  await unavailableContext.close();
  // Hold a previous database version open as another tab would during an
  // upgrade. Storage must report the block and recover once it is released.
  const blockedContext = await allToolsContext();
  const holdingPage = await blockedContext.newPage();
  await holdingPage.goto(origin + '/src/aes.js');
  await holdingPage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexfield-vault', 2);
    request.onsuccess = () => { window.blockingDatabase = request.result; resolve(); };
    request.onerror = () => reject(request.error);
  }));
  const blockedPage = await blockedContext.newPage();
  await blockedPage.goto(origin + '/');
  await blockedPage.locator('#vault-status').getByText(/blocked by another open tab/).waitFor();
  await blockedPage.locator('#key-center-status').getByText(/blocked by another open tab/).waitFor();
  await holdingPage.evaluate(() => window.blockingDatabase.close());
  await blockedPage.reload();
  await blockedPage.locator('#vault-count').getByText('No saved encrypted packages.').waitFor();
  await blockedContext.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpectedRequests, []);
  console.log(`Passed P0 and P1 browser regressions in ${browser.version()}.`);
} finally {
  await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit');
    server.kill();
    await exit;
  }
}
