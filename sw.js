const prefix='glog-shell-'+self.registration.scope+'-', name=prefix+'a4661aed1db2a8', files=["./assets/glog-demo-year-OrmgTiE_.yaml","./assets/health.worker-otcEIUA1.js","./assets/icon-180.png","./assets/icon-192.png","./assets/icon-512.png","./assets/index-DTa_a7kJ.css","./assets/index-QItUqQz2.js","./example.yaml","./glog.svg","./index.html","./manifest.webmanifest","./notices.txt"];
// An open training tab can outlive several releases. Activate the complete
// new shell for subsequent navigations without reloading running workouts.
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(name);
 await cache.addAll(files.map(p=>new Request(p,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const c of await caches.keys())if(c.startsWith(prefix)&&c!==name)await caches.delete(c);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const req=e.request, url=new URL(req.url);
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 e.respondWith((async()=>{const c=await caches.open(name);const saved=await c.match(req.mode==='navigate'?'./index.html':req,{ignoreSearch:true});return saved||fetch(req)})())
});