const prefix='glog-shell-'+self.registration.scope+'-', name=prefix+'d7f3ed791d8c9a', files=["./assets/glog-demo-year-OrmgTiE_.yaml","./assets/health.worker-DBTkrSZF.js","./assets/icon-180.png","./assets/icon-192.png","./assets/icon-512.png","./assets/index-BEM7fMZX.css","./assets/index-Dm7n-PAP.js","./example.yaml","./glog.svg","./index.html","./manifest.webmanifest","./notices.txt"];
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