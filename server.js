import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { appPagePaths } from './src/navigation.js';

const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('PORT must be an integer from 0 to 65535 (0 chooses a free port).');
  process.exit(1);
}

const html = 'text/html; charset=utf-8';
const javascript = 'text/javascript; charset=utf-8';
const routes = new Map([
  ...appPagePaths.map(path => [path, ['index.html', html]]),
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/sw.js', ['sw.js', javascript]],
  ['/src/app.js', ['src/app.js', javascript]],
  ['/src/navigation.js', ['src/navigation.js', javascript]],
  ['/src/workshop-sync.js', ['src/workshop-sync.js', javascript]],
  ['/src/exercises.js', ['src/exercises.js', javascript]],
  ['/src/aesx-draft.js', ['src/aesx-draft.js', javascript]],
  ['/src/protect-preview.js', ['src/protect-preview.js', javascript]],
  ['/src/aes.js', ['src/aes.js', javascript]],
]);

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://localhost');
    const page = url.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
    const route = routes.get(url.pathname) ?? (appPagePaths.includes(page) ? routes.get(page) : undefined);
    if (!route) {
      response.writeHead(404).end('Not found');
      return;
    }
    const [file, contentType] = route;
    const data = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch {
    response.writeHead(500).end('Could not load the app');
  }
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + port + ' is already in use. Set $env:PORT to a free port, then run npm start.');
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log('HEXFIELD: http://127.0.0.1:' + server.address().port));
