import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const manifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'));
const base = manifest.basePath;
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (!path.startsWith(base)) return res.writeHead(404).end();
  let requested = path.slice(base.length);
  if (!requested || requested.endsWith('/')) requested += 'index.html';
  if (!Object.hasOwn(manifest.files, requested) && Object.hasOwn(manifest.files, requested + '/index.html')) {
    return res.writeHead(301, { Location: path + '/' }).end();
  }
  if (!Object.hasOwn(manifest.files, requested)) return res.writeHead(404).end();
  const type = requested.endsWith('.html') ? 'text/html' : requested.endsWith('.css') ? 'text/css' : 'text/javascript';
  const body = await readFile('dist/' + requested);
  res.writeHead(200, { 'Content-Type': type }).end(body);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.HEXFIELD_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
  const context = await browser.newContext();
  const page = await context.newPage();
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url())));
  await page.goto(origin + base + 'academy/');
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  assert.equal(await page.locator('section.active-page').getAttribute('id'), 'academy');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Lab', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, base + 'lab');
  assert.equal(await page.locator('section.active-page').getAttribute('id'), 'showcase');
  await context.setOffline(true);
  await page.goto(origin + base + 'protect/#receive');
  assert.equal(await page.locator('section.active-page').getAttribute('id'), 'protect');
  assert.equal(new URL(page.url()).pathname, base + 'protect/');
  for (const legacyPath of ['protect/#vault', 'saved/', 'keys/']) {
    await page.goto(origin + base + legacyPath);
    assert.equal(await page.locator('section.active-page').getAttribute('id'), 'protect', legacyPath);
  }
  assert.ok(requests.every(url => url.origin === origin && url.pathname.startsWith(base)));
  console.log('Static navigation, deep links and offline reload passed at ' + base);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
