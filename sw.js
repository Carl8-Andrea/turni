// Rete prima (per ricevere gli aggiornamenti), copia salvata quando manca la rete
const C='turni-v1';
const FILES=['./','index.html','bus.jpg','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','pdf.min.js','pdf.worker.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('turni-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith((async()=>{
    const c=await caches.open(C);
    try{
      const r=await fetch(e.request,{signal:AbortSignal.timeout(6000)});
      if(r.ok||r.type==='opaque')e.waitUntil(c.put(e.request,r.clone()));
      return r;
    }catch(err){const m=await c.match(e.request,{ignoreSearch:e.request.mode==='navigate'});if(m)return m;throw err}
  })());
});
