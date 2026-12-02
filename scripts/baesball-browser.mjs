import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { decryptBlock, parseBlock } from '../src/aes.js';

const server = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: '0', HEXFIELD_DB: ':memory:' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup))?.[1];
  assert.ok(origin);
  browser = await chromium.launch({
    channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    chromiumSandbox: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/lab');
  await page.evaluate(() => { document.body.dataset.spaProbe = 'preserved'; });
  await page.locator('header').getByRole('link', { name: 'BAESBALL', exact: true }).click();
  assert.equal(page.url(), origin + '/baesball');
  assert.equal(await page.locator('body').getAttribute('data-spa-probe'), 'preserved');
  const root = page.locator('#baesball');
  const action = page.locator('#baes-action');
  const phase = () => root.getAttribute('data-phase');
  await action.waitFor();
  await page.waitForFunction(() => document.querySelector('#baesball').dataset.phase === 'idle');

  await page.setViewportSize({ width: 1440, height: 678 });
  assert.ok(await action.evaluate(button => button.getBoundingClientRect().bottom <= innerHeight));
  await page.setViewportSize({ width: 1440, height: 950 });
  if (process.env.HEXFIELD_BAESBALL_SCREENSHOT) {
    await page.screenshot({ path: process.env.HEXFIELD_BAESBALL_SCREENSHOT });
  }
  for (const width of [320, 390, 710, 1024]) {
    await page.setViewportSize({ width, height: 820 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, width + 'px');
  }
  await page.setViewportSize({ width: 1440, height: 950 });

  const time = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(+time + 1000));
  await page.evaluate(() => {
    // Select the first mystery and its first alternative for each detail.
    const random = Math.random;
    let calls = 0;
    Math.random = () => calls++ < 4 ? .1 : random();
  });
  await page.keyboard.press('Space');
  assert.equal(await phase(), 'ready');
  const choice = page.locator('#baes-key-choices button');
  const keys = await choice.locator('code').allTextContents();
  assert.equal(new Set(keys).size, 3);
  assert.ok(keys.every(key => /^[A-F0-9]{32}$/.test(key)));
  const click = locator => locator.evaluate(button => button.click());
  const startPitch = async () => {
    await click(action);
    assert.equal(await phase(), 'windup');
    for (let i = 0; i < 15 && await phase() === 'windup'; i++) await page.clock.runFor(60);
    assert.equal(await phase(), 'flying');
  };
  const hitPitch = async (touch = false) => {
    await startPitch();
    const openWindow = () => page.locator('#baes-timing').evaluate(el => el.classList.contains('on-time'));
    for (let i = 0; i < 17 && !await openWindow(); i++) await page.clock.runFor(80);
    assert.equal(await openWindow(), true);
    if (touch) await page.locator('#baes-diamond').dispatchEvent('pointerdown', { isPrimary: true, pointerType: 'touch', button: 0 });
    else await page.keyboard.press('Space');
    assert.equal(await phase(), 'landing');
    await page.clock.runFor(520);
    assert.equal(await phase(), 'key');
    const ciphertext = parseBlock(await page.locator('#baes-cipher').textContent());
    const candidates = keys.map(key => new TextDecoder().decode(decryptBlock(ciphertext, parseBlock(key)).plaintext).trimEnd());
    const clues = ['Beneath a bench', 'Use west dugout', 'Wait for 3 outs', 'Inning five', 'Costume reveal', 'Bring a fox tail'];
    const correct = candidates.findIndex(message => clues.includes(message));
    assert.ok(correct >= 0, 'A real key recovers the story clue');
    return { correct, clue: candidates[correct] };
  };
  const first = await hitPitch();
  await click(choice.nth(first.correct));
  assert.equal(await phase(), 'replay');
  assert.equal(await page.locator('#baes-replay-progress').getAttribute('max'), '40');
  assert.ok(await page.locator('#baes-motion .moving-byte').count() > 0);
  await page.clock.runFor(5000);
  assert.equal(await phase(), 'ready');
  assert.equal(await page.locator('#baes-log li[data-result=decoded] code').textContent(), first.clue);

  const second = await hitPitch(true);
  await click(choice.nth((second.correct + 1) % keys.length));
  assert.ok((await choice.evaluateAll(buttons => buttons.every(button => button.disabled))));
  await click(choice.nth(second.correct));
  await click(page.locator('#baes-skip'));
  assert.equal(await phase(), 'ready');
  assert.equal(await page.locator('#baes-log li[data-result=wrong]').count(), 1);

  await startPitch();
  await page.keyboard.press('Space');
  await page.clock.runFor(400);
  assert.equal(await page.locator('#baes-log li[data-result=miss] code').textContent(), 'Too early');
  await startPitch();
  await page.clock.runFor(1700);
  assert.equal(await page.locator('#baes-log li[data-result=miss]').count(), 2);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let i = 0; i < 2; i++) {
    const intercept = await hitPitch();
    await click(choice.nth(intercept.correct));
    assert.ok(['ready', 'question'].includes(await phase()));
  }
  assert.equal(await phase(), 'question');
  const answers = page.locator('#baes-answers button');
  assert.equal(await answers.count(), 4);
  await click(answers.filter({ hasText: 'Reveal the fox mascot at the west dugout after the fifth inning.' }));
  assert.equal(await page.locator('#baes-verdict').textContent(), 'You cracked the conversation.');
  await click(page.locator('#baes-again'));
  assert.equal(await phase(), 'ready');
  assert.equal(await page.locator('#baes-count').textContent(), '0 / 6');
  assert.equal(await page.locator('#baes-log li[data-result=empty]').count(), 6);
  assert.deepEqual(errors, []);
  console.log('Passed BAESBALL timing, keyboard and touch swings, real AES replay, one key guess, mystery, and restart.');
} finally {
  await browser?.close();
  server.kill();
}
