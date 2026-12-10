const CACHE='gym-command-v12';
const ASSETS=['./','./index.html','./style.css','./app.js','./engine.js','./focus-engine.js','./account.js','./journal.js','./catalog.js','./programs.js','./library-ui.js','./analytics.js','./analytics-ui.js','./export.js','./backup.js','./spotify.js','./state-validation.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./media/cardio-bike.jpg','./media/cardio-treadmill.jpg','./media/cardio-elliptical.jpg',...Array.from({length:50},(_,i)=>['./media/ex'+i+'-0.jpg','./media/ex'+i+'-1.jpg']).flat()];
const urls=new Map(ASSETS.map(a=>[new URL(a,self.registration.scope).pathname,new URL(a,self.registration.scope).href]));
// No skipWaiting: an existing Focus session stays on the loaded application version.
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('gym-command-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),asset=urls.get(u.pathname);if(e.request.method!=='GET'||u.origin!==self.location.origin||!asset)return;e.respondWith(caches.open(CACHE).then(c=>c.match(asset)).then(hit=>hit||fetch(e.request)))});
