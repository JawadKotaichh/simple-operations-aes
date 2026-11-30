const CACHE='hexfield-shell-v54';
const SHELL=['./','./index.html','./style.css','./src/app.js','./src/navigation.js','./src/workshop-sync.js','./src/exercises.js','./src/aes.js','./src/aesx-draft.js','./src/protect-preview.js'];
const PAGES=['/lab','/showcase','/explore','/academy','/playground','/protect','/saved','/keys','/help'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('hexfield-shell-')&&key!==CACHE).map(key=>caches.delete(key))))));
// Cache only known static shell resources, never user input or arbitrary responses.
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 const allowed=new Set(SHELL.map(path=>new URL(path,self.registration.scope).pathname));
 const page=url.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
 if(event.request.method!=='GET'||url.origin!==self.location.origin||(!allowed.has(url.pathname)&&!PAGES.includes(page))||url.search)return;
 event.respondWith((async()=>{
  try {const response=await fetch(event.request);if(response.ok){try {const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}catch{/* A cache quota or storage error must not discard a successful network response. */}}return response;}
  catch {
   try {
    const cache=await caches.open(CACHE);
    const cached=await cache.match(event.request);
    if(cached)return cached;
    if(event.request.mode==='navigate')return (await cache.match(new URL('./',self.registration.scope).href))||Response.error();
   } catch {/* Storage may be unavailable or evicted while offline. */}
   return Response.error();
  }
 })());
});
