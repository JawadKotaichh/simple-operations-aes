import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { buildPackage } from '../src/aesx-draft.js';

const out = resolve(process.argv[2] || 'dist/p1-device-fixtures');
await mkdir(out, { recursive: true });
const hashes = [];
async function save(name, bytes) {
  await writeFile(join(out, name), bytes);
  hashes.push(`${createHash('sha256').update(bytes).digest('hex')}  ${name}`);
}

const MiB = 1024 * 1024;
const text = Buffer.from('HEXFIELD synthetic fixture\nAES bytes: α 💡\n');
await save('sample.txt', text);
await save('sample.bin', Buffer.from([0, 255, 165, 13, 10]));
await save('empty.bin', Buffer.alloc(0));
await save('single-1MiB.bin', Buffer.alloc(MiB, 31));
for (let number = 1; number <= 5; number++) {
  await save(`bundle-${number}-5MiB.bin`, Buffer.alloc(5 * MiB, number));
}
await save('single-25MiB.bin', Buffer.alloc(25 * MiB, 25));
await save('oversized-25MiB-plus-one.bin', Buffer.alloc(25 * MiB + 1, 26));

const key = '00112233445566778899AABBCCDDEEFF';
const valid = await buildPackage([{ name: 'sample.txt', type: 'text', mime: 'text/plain', bytes: text }], { mode: 'key', secret: key });
const segments = valid.split('.');
segments[4] = (segments[4][0] === 'A' ? 'B' : 'A') + segments[4].slice(1);
await save('public-sample.aesx', valid);
await save('altered-sample.aesx', segments.join('.'));
await writeFile(join(out, 'SHA256SUMS.txt'), hashes.join('\n') + '\n');
await writeFile(join(out, 'README.txt'), [
  'All files contain synthetic test data.',
  'The public sample uses disposable fixture key ' + key + '.',
  'The altered sample must fail authentication with the same key.',
  'The oversized file is one byte above the preview cap.',
  'Use SHA256SUMS.txt to compare the exact names and bytes of restored payloads.',
  'The 25 MiB bundle contains bundle-1-5MiB.bin through bundle-5-5MiB.bin.',
].join('\n') + '\n');
console.log(out);
