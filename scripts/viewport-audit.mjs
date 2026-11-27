import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || undefined, chromiumSandbox: true });
const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /HEXFIELD: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(startup))?.[1];
  assert.ok(origin);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(origin);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let iteration = 0; iteration < 30; iteration++) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setViewportSize({ width: 360, height: 900 });
    const measurements = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const elements = [...document.querySelectorAll('body *')].map(element => {
        const box = element.getBoundingClientRect();
        const ownText = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()).map(node => {
          const range = document.createRange(); range.selectNodeContents(node);
          return { text: node.textContent.trim().slice(0, 30), right: range.getBoundingClientRect().right + scrollX };
        });
        return { tag: element.tagName, id: element.id, className: String(element.className), text: element.textContent.trim().slice(0, 30), left: box.left + scrollX, right: box.right + scrollX, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, ownText };
      });
      return { width, scrollWidth: document.documentElement.scrollWidth, scrollX, offenders: elements.filter(element => element.right > width + 0.1 || element.ownText.some(text => text.right > width + 0.1)).slice(0, 20), overflowingBoxes: elements.filter(element => element.scrollWidth > element.clientWidth + 1).slice(0, 20) };
    });
    assert.ok(measurements.scrollWidth <= measurements.width, `Iteration ${iteration}: ${JSON.stringify(measurements)}`);
  }
  console.log('30 desktop-to-mobile resizes passed without horizontal overflow.');
} finally {
  await browser.close();
  if (server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit');
    server.kill();
    await exit;
  }
}
