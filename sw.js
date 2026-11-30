/* DyA Inglés service worker: the whole course works offline.
   App shell + content are cached on install; recorded audio is cached the first time it plays. */
const VERSION='dya-ingles-v4';
const SHELL=['./','index.html','shim.js','ml.js','roasts.js','sync.js', 'news.js', 'config.js', 'gaccount.js', 'voz/voz.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png',
 'fonts/Poppins-Regular.ttf','fonts/Poppins-Medium.ttf','fonts/Poppins-SemiBold.ttf','fonts/Poppins-Bold.ttf',
 'content/A1.json','content/A2.json','content/B1.json','content/B2.json','content/C1.json','content/C2.json','content/roleplays.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION&&k!=='dya-ingles-audio'&&k!=='arepa-meta').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const audio=u.pathname.includes('/audio/');
 // network first for the shell (so every update arrives), cache as fallback; cache first for audio
 e.respondWith(audio?caches.open('dya-ingles-audio').then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r})
  :fetch(e.request).then(r=>{if(r.ok){const cl=r.clone();caches.open(VERSION).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
/* daily reminder (Chrome periodic background sync) */
self.addEventListener('periodicsync',e=>{if(e.tag!=='arepa-daily')return;e.waitUntil((async()=>{let m={};try{const c=await caches.open('arepa-meta');const r=await c.match('/meta');if(r)m=await r.json()}catch(x){}
 const today=new Date().toISOString().slice(0,10);if(m.last===today)return;
 const body=m.roast?'¿Y entonces? La racha de '+(m.streak||0)+' días no se cuida sola, perezoso.':'Tu lección de hoy te espera. ¡Cinco minutos y listo!';
 await self.registration.showNotification('Profe Arepa',{body,icon:'icons/icon-192.png',tag:'arepa-daily'})})())});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(cs=>cs.length?cs[0].focus():self.clients.openWindow('./')))});
