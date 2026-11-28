import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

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
