// Cache only public static app-shell assets. Never cache Firebase/API responses,
// private notes, article summaries, medicine photos, or personal account data.
const CACHE="mahendra-hub-public-shell-v1";
const SHELL=["./","./index.html","./cfa-planner.js","./install.js",
  "./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
const ROOT=self.registration.scope;
const ALLOWED=new Set(SHELL.map(name=>new URL(name,ROOT).href));
self.addEventListener("install",event=>{
  event.waitUntil(
    caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())
  );
});
self.addEventListener("activate",event=>{
  event.waitUntil(
    caches.keys().then(keys=>Promise.all(keys
      .filter(k=>k.startsWith("mahendra-hub-public-shell-")&&k!==CACHE)
      .map(k=>caches.delete(k)))).then(()=>self.clients.claim())
  );
});
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(!ALLOWED.has(url.href)&&req.mode!=="navigate")return;
  if(!url.href.startsWith(ROOT))return;
  event.respondWith(
    fetch(req).then(response=>{
      if(response.ok&&ALLOWED.has(url.href)){
        const clone=response.clone();
        event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,clone)));
      }
      return response;
    }).catch(async()=>{
      const cached=await caches.match(req);
      if(cached)return cached;
      if(req.mode==="navigate")return caches.match(new URL("./index.html",ROOT).href);
      return Response.error();
    })
  );
});
