const prefix='travel:'+self.registration.scope+'|';
const cacheName=prefix+'v9';
const shell=['./','./index.html','./style.css','./app.js','./drive.js','./share.js','./cloud-share.js','./publish.js','./vendor/peerjs.js','./vendor/peerjs.LICENSE','./manifest.json','./icon-192.png','./icon-512.png','./vendor/pannellum.js','./vendor/pannellum.css','./vendor/fflate.js','./vendor/pannellum.LICENSE','./vendor/fflate.LICENSE','./data/trips.json'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(shell);
  const trips=await (await cache.match('./data/trips.json')).json();
  await Promise.allSettled(trips.map(t=>cache.add(t.thumb)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  if(req.headers.has('Range')||new URL(req.url).pathname.endsWith('.bin'))return;
  const path=req.url.slice(self.registration.scope.length);
  if(path.startsWith('admin')||path.startsWith('gallery/'))return;
  const photo=req.url.startsWith(new URL('./photos/',self.registration.scope).href);
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const cached=await cache.match(req);
    if(photo&&cached)return cached;
    try{
      const res=await fetch(req);
      if(res.ok&&res.status===200){
        const write=cache.put(req,res.clone()).catch(()=>{});
        e.waitUntil(write);
      }
      return res;
    }catch{return cached||Response.error()}
  })());
});
