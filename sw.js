const CACHE='hexfield-shell-v65';
const BASE=new URL(self.registration.scope).pathname;
const scopedCache=CACHE+(BASE==='/'?'':':'+BASE);
const SHELL=['./','./index.html','./style.css','./src/app.js','./src/navigation.js','./src/workshop-sync.js','./src/exercises.js','./src/aes.js','./src/secure.js','./src/aesx-draft.js','./src/protect-preview.js','./src/byte-motion.js','./src/baesball.js','./src/baesball-field.js'];
const PAGES=['/lab','/showcase','/explore','/academy','/playground','/baesball','/protect','/saved','/keys','/help'];
const allowed=new Set(SHELL.map(path=>new URL(path,self.registration.scope).pathname));
self.addEventListener('install',event=>event.waitUntil(caches.open(scopedCache).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>{
 if(!key.startsWith('hexfield-shell-')||key===scopedCache)return false;
 const separator=key.indexOf(':');
 return (separator===-1?'/':key.slice(separator+1))===BASE;
}).map(key=>caches.delete(key))))));
// Cache only known static shell resources, never user input or arbitrary responses.
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 const page=url.pathname.startsWith(BASE)?('/'+url.pathname.slice(BASE.length)).replace(/\/index\.html$/, '').replace(/\/$/, ''):'';
 if(event.request.method!=='GET'||url.origin!==self.location.origin||(!allowed.has(url.pathname)&&!PAGES.includes(page))||url.search)return;
 event.respondWith((async()=>{
  try {const response=await fetch(event.request);if(response.ok){try {const cache=await caches.open(scopedCache);await cache.put(event.request,response.clone());}catch{/* A cache quota or storage error must not discard a successful network response. */}}return response;}
  catch {
   try {
    const cache=await caches.open(scopedCache);
    const cached=await cache.match(event.request);
    if(cached)return cached;
    if(event.request.mode==='navigate')return (await cache.match(new URL('./',self.registration.scope).href))||Response.error();
   } catch {/* Storage may be unavailable or evicted while offline. */}
   return Response.error();
  }
 })());
});
