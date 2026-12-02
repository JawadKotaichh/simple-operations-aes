import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

async function workerFixture() {
 const listeners={},storage=new Map(),added=[];
 let cacheFailure=false;
 const cache={addAll:async paths=>{added.push(...paths)},put:async (request,response)=>{if(cacheFailure)throw Error('cache unavailable');storage.set(request.url,response)},match:async request=>storage.get(typeof request === 'string' ? request : request.url)?.clone()};
 const caches={open:async()=>cache,keys:async()=>['hexfield-shell-v2','hexfield-shell-v64','hexfield-shell-v65','unrelated'],delete:async key=>{added.push('deleted:'+key)},match:async()=>new Response('unrelated cache')};
 const self={location:{origin:'http://localhost:4173'},registration:{scope:'http://localhost:4173/'},addEventListener:(name,fn)=>listeners[name]=fn};
 let offline=false;
 const context={self,caches,URL,Response,fetch:async request=>{if(offline)throw Error('offline');return new Response('shell:'+request.url)}};
 vm.runInNewContext(await readFile(new URL('../sw.js',import.meta.url),'utf8'),context);
 return {listeners,added,storage,setOffline:value=>offline=value,setCacheFailure:value=>cacheFailure=value};
}
function request(path,method='GET'){return {url:'http://localhost:4173'+path,method};}
test('offline shell caches known resources and serves cached response on network failure',async()=>{
 const fixture=await workerFixture();let install;fixture.listeners.install({waitUntil:p=>install=p});await install;
 for (const module of ['aes.js', 'secure.js', 'baesball.js', 'baesball-field.js', 'byte-motion.js']) assert.ok(fixture.added.includes('./src/' + module));
 let active;fixture.listeners.activate({waitUntil:p=>active=p});await active;assert.ok(fixture.added.includes('deleted:hexfield-shell-v2'));assert.ok(fixture.added.includes('deleted:hexfield-shell-v64'));assert.ok(!fixture.added.includes('deleted:hexfield-shell-v65'));assert.ok(!fixture.added.includes('deleted:unrelated'));
 let response;fixture.listeners.fetch({request:request('/src/aes.js'),respondWith:p=>response=p});assert.equal(await (await response).text(),'shell:http://localhost:4173/src/aes.js');
 fixture.setOffline(true);fixture.listeners.fetch({request:request('/src/aes.js'),respondWith:p=>response=p});assert.equal(await (await response).text(),'shell:http://localhost:4173/src/aes.js');
});
test('service worker ignores requests outside the static shell',async()=>{
 const fixture=await workerFixture();let intercepted=false;const send=req=>fixture.listeners.fetch({request:req,respondWith:()=>intercepted=true});
 for(const req of [request('/private.js'),request('/index.html?key=secret'),request('/index.html','POST'),{url:'https://example.com/index.html',method:'GET'}]){send(req);assert.equal(intercepted,false);}
});
test('cache write failures preserve successful network responses',async()=>{
 const fixture=await workerFixture();fixture.setCacheFailure(true);
 let response;fixture.listeners.fetch({request:request('/src/aes.js'),respondWith:p=>response=p});
 assert.equal(await (await response).text(),'shell:http://localhost:4173/src/aes.js');
});
test('offline navigation uses cached shell or reports network error after eviction',async()=>{
 const fixture=await workerFixture();fixture.setOffline(true);
 fixture.storage.set('http://localhost:4173/',new Response('cached home'));
 let response;
 for (const page of ['/explore','/lab','/academy/','/playground/index.html','/baesball','/protect','/saved','/keys','/help']) {
  fixture.listeners.fetch({request:{...request(page),mode:'navigate'},respondWith:p=>response=p});
  assert.equal(await (await response).text(),'cached home');
 }
 fixture.storage.clear();fixture.listeners.fetch({request:{...request('/academy'),mode:'navigate'},respondWith:p=>response=p});
 assert.equal((await response).type,'error');
});
test('offline fallback does not use an unrelated cache when the current shell is missing',async()=>{
 const fixture=await workerFixture();fixture.setOffline(true);
 let response;fixture.listeners.fetch({request:request('/src/aes.js'),respondWith:p=>response=p});
 assert.equal((await response).type,'error');
});
