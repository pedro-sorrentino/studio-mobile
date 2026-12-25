const CACHE='studio-mobile-pwa-v1.2.0';
const CORE=['./','./index.html','./style.css','./app.js','./app.js?v=1.2.0','./audio.js','./audio.js?v=1.2.0','./storage.js','./storage.js?v=1.1.0','./capture-compat.js','./capture-compat.js?v=1.1.0','./capture-worklet.js','./dynamics-worklet.js','./manifest.webmanifest','./icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(path=>new Request(new URL(path,self.location.href),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('studio-mobile-pwa-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 const base=new URL('./',self.location.href);if(!e.request.url.startsWith(base.href))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.match('./index.html')));return}
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)));
});
