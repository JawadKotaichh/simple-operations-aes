import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const channel = process.env.HEXFIELD_BROWSER_CHANNEL || 'chrome';
const profilePrefix = join(tmpdir(), 'hexfield-zoom-');
const profile = await mkdtemp(profilePrefix);
let server;
let context;
try {
  await mkdir(join(profile, 'Default'));
  // Chromium stores the default partition's browser page zoom under x.
  const zoomLevel = Math.log(2) / Math.log(1.2);
  const preferences = { partition: { default_zoom_level: { x: zoomLevel } } };
  await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify(preferences));
  context = await chromium.launchPersistentContext(profile, {
    channel, chromiumSandbox: true, viewport: null,
    args: ['--window-size=1280,900', '--force-device-scale-factor=1'],
  });
  server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup))?.[1];
  assert.ok(origin);
  const page = context.pages()[0];
  const inspectLayout = async label => {
    const layout = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      return { zoom: devicePixelRatio, width: innerWidth, document: document.documentElement.scrollWidth };
    });
    assert.equal(layout.zoom, 2, 'Expected true browser page zoom with device scale factor one.');
    assert.ok(layout.document <= layout.width, `${label} at 200% zoom: ${JSON.stringify(layout)}`);
  };
  for (const theme of ['dark', 'light']) {
    await page.goto(origin + '/lab');
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme-toggle').click();
    await page.locator('#lab-mode').selectOption('Deep Dive');
    await page.locator('#round-next').click();
    await page.locator('#stage-select').selectOption('subBytes');
    await page.locator('#sbox-reference summary').click();
    for (const [path, section] of [
      ['/lab', 'round-label'], ['/academy', 'academy'], ['/playground', 'playground'],
      ['/protect', 'protect'], ['/protect#receive', 'receive'], ['/protect#key-center', 'key-center'],
      ['/protect#vault', 'vault'], ['/help', 'about'],
    ]) {
      if (page.url() !== origin + path) await page.goto(origin + path);
      await page.locator('#' + section).scrollIntoViewIfNeeded();
      await inspectLayout(`${theme} ${section}`);
    }
    await page.locator('#open-search').click();
    await page.getByRole('searchbox', { name: 'Search tools and concepts' }).press('Escape');
    assert.equal(await page.locator('#open-search').evaluate(element => document.activeElement === element), true);
  }
  console.log(`Passed 200% browser page zoom, expanded Lab, eight tool destinations and dialog focus in both themes using ${channel}.`);
} finally {
  await context?.close();
  if (server?.exitCode === null && server.signalCode === null) server.kill();
  assert.ok(profile.startsWith(profilePrefix) && profile !== profilePrefix);
  await rm(profile, { recursive: true, force: true });
}
