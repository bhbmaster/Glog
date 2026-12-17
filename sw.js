const prefix='glog-shell-'+self.registration.scope+'-', name=prefix+'5db1541547bc88', files=["./assets/health.worker-DznhdLZj.js","./assets/icon-180.png","./assets/icon-192.png","./assets/icon-512.png","./assets/index-BX7tW0JW.css","./assets/index-C51T8MON.js","./example.yaml","./glog.svg","./index.html","./manifest.webmanifest","./notices.txt"];
self.addEventListener('install', e=>e.waitUntil(caches.open(name).then(cache=>cache.addAll(files.map(p=>new Request(p,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const c of await caches.keys())if(c.startsWith(prefix)&&c!==name)await caches.delete(c);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const req=e.request, url=new URL(req.url);
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 e.respondWith((async()=>{const c=await caches.open(name);const saved=await c.match(req.mode==='navigate'?'./index.html':req,{ignoreSearch:true});return saved||fetch(req)})())
});