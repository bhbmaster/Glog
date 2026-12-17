import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && d.name !== 'sw.js')
  .map((d) => (d.parentPath + '/' + d.name).replace(/^dist\//, './').replaceAll('\\', '/'))
  .sort()
const hash = createHash('sha256')
paths.forEach((p) => hash.update(readFileSync('dist/' + p)))
const code = `const prefix='glog-shell-'+self.registration.scope+'-', name=prefix+'${hash.digest('hex').slice(0, 14)}', files=${JSON.stringify(paths)};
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
});`
writeFileSync('dist/sw.js', code)
writeFileSync('dist/.nojekyll', '')
