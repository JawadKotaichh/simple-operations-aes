import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const manifest=JSON.parse(await readFile('dist/manifest.json','utf8'));
assert.equal(manifest.format,'HEXFIELD static build v1');
for(const [name,expected] of Object.entries(manifest.files)){
 const data=await readFile(`dist/${name}`);
 assert.equal(createHash('sha256').update(data).digest('hex'),expected,`Integrity mismatch: ${name}`);
}
const html=await readFile('dist/index.html','utf8');
for(const marker of ['id="message"','id="key"','id="round-buttons"','id="key-buttons"',`src="${manifest.basePath}src/app.js"`]) assert.ok(html.includes(marker),`Missing ${marker}`);
for (const route of ['lab', 'academy', 'playground', 'baesball', 'protect', 'saved', 'keys', 'help']) {
 assert.equal(manifest.files[`${route}/index.html`], manifest.files['index.html'], `Missing static page for ${route}`);
}
const worker = await readFile('dist/sw.js', 'utf8');
const app = await readFile('dist/src/app.js', 'utf8');
const cacheName = /const CACHE=['"](hexfield-shell-v[0-9]+)['"]/.exec(worker)?.[1];
assert.ok(cacheName && app.includes("const cacheName = '" + cacheName + "'"), 'Offline readiness must check the current worker cache.');
assert.doesNotMatch(await readFile('dist/src/workshop-sync.js','utf8'), /127\.0\.0\.1|localhost/);
console.log(`Verified ${Object.keys(manifest.files).length} static files and required Showcase controls.`);
