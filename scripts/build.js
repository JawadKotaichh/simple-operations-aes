import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { appPagePaths } from '../src/navigation.js';
const assets=['index.html','style.css','sw.js','src/app.js','src/navigation.js','src/workshop-sync.js','src/exercises.js','src/aes.js','src/secure.js','src/aesx-draft.js','src/protect-preview.js','src/byte-motion.js','src/baesball.js','src/baesball-field.js'];
const files=assets.map(name=>[name,name]);
for (const path of appPagePaths) {
 if (!['/', '/index.html', '/connected'].includes(path)) files.push(['index.html', path.slice(1)+'/index.html']);
}
const output=resolve(process.env.HEXFIELD_BUILD_DIR ?? 'dist');
const basePath=(process.env.HEXFIELD_BASE_PATH ?? '/').replace(/\/+$/, '') + '/';
if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(basePath)) throw new Error('Use a slash-delimited HEXFIELD_BASE_PATH.');
const configuredOrigin=process.env.HEXFIELD_CONNECTED_ORIGIN;
const connectedOrigin=configuredOrigin ? new URL(configuredOrigin) : undefined;
if (connectedOrigin && (connectedOrigin.protocol !== 'https:' || connectedOrigin.origin !== configuredOrigin)) {
  throw new Error('HEXFIELD_CONNECTED_ORIGIN must be an HTTPS origin.');
}
files.push(['index.html', '404.html']);
const manifest={format:'HEXFIELD static build v1',basePath,files:{}};
for(const [source,name] of files){
 let data=await readFile(source,'utf8');
 if(source==='index.html')data=data.replaceAll(/\b(href|src)="\/(?!\/)/g,`$1="${basePath}`);
 if(source==='src/workshop-sync.js'){
  data=data.replace(/^export const (PILOT_ORIGIN|WORKSHOP_ORIGIN) = .*;$/gm,(_,name)=>{
    const value = name==='PILOT_ORIGIN' && process.env.HEXFIELD_CONNECTED_SAME_ORIGIN !== '1' ?
      JSON.stringify(connectedOrigin?.origin ?? '') : 'globalThis.location?.origin ?? ""';
    return `export const ${name} = ${value};`;
  });
 }
 await mkdir(dirname(resolve(output,name)),{recursive:true});
 await writeFile(resolve(output,name),data);
 manifest.files[name]=createHash('sha256').update(data).digest('hex');
}
await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Built ${files.length} files in ${output}`);
