import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

await mkdir(new URL('dist/', import.meta.url), { recursive: true });
await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ['client.mjs'],
  outfile: 'dist/client.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome120', 'firefox120', 'safari17'],
  legalComments: 'external',
});
await copyFile(
  new URL('node_modules/@matrix-org/matrix-sdk-crypto-wasm/pkg/matrix_sdk_crypto_wasm_bg.wasm', import.meta.url),
  new URL('dist/matrix_sdk_crypto_wasm_bg.wasm', import.meta.url),
);
const workshop = spawnSync(process.execPath, ['scripts/build.js'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit',
  env: { ...process.env, HEXFIELD_BUILD_DIR: 'pilot/dist/workshop', HEXFIELD_BASE_PATH: '/workshop/',
    HEXFIELD_CONNECTED_SAME_ORIGIN: '1' },
});
if (workshop.status !== 0) throw workshop.error ?? new Error('Embedded Workshop build failed.');
