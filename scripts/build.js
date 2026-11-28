import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { appPagePaths } from '../src/navigation.js';
const assets=['index.html','style.css','sw.js','src/app.js','src/navigation.js','src/workshop-sync.js','src/exercises.js','src/aes.js','src/secure.js','src/aesx-draft.js','src/protect-preview.js'];
const files=assets.map(name=>[name,name]);
for (const path of appPagePaths) {
 if (path !== '/' && path !== '/index.html') files.push(['index.html', path.slice(1)+'/index.html']);
}
const output=resolve('dist');
const manifest={format:'HEXFIELD static build v1',files:{}};
for(const [source,name] of files){const data=await readFile(source);await mkdir(dirname(resolve(output,name)),{recursive:true});await copyFile(source,resolve(output,name));manifest.files[name]=createHash('sha256').update(data).digest('hex');}
await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Built ${files.length} files in ${output}`);
