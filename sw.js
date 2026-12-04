/* DyA Inglés service worker: the whole course works offline.
   App shell + content are cached on install; recorded audio is cached the first time it plays. */
const VERSION='dya-ingles-v10';
const SHELL=['./','index.html','shim.js','ml.js','roasts.js','sync.js', 'news.js', 'chismes.js', 'mapa.js', 'config.js', 'gaccount.js', 'avisos.js', 'avisos.json', 'voz/voz.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png',
 'fonts/Poppins-Regular.ttf','fonts/Poppins-Medium.ttf','fonts/Poppins-SemiBold.ttf','fonts/Poppins-Bold.ttf',
 'content/A1.json','content/A2.json','content/B1.json','content/B2.json','content/C1.json','content/C2.json','content/roleplays.json','content/pronunciacion.json'];
// the word bank and the real sentences (big, and written little by little): cached when they exist
const MORE=['A1','A2','B1','B2','C1','C2'].flatMap(l=>['content/vocab-'+l+'.json','content/frases-'+l+'.json']);
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL).then(()=>Promise.all(MORE.map(u=>c.add(u).catch(()=>{}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION&&k!=='dya-ingles-audio'&&k!=='arepa-meta').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const audio=/\/audio(-dya)?\//.test(u.pathname);
 // network first for the shell (so every update arrives), cache as fallback; cache first for audio
 e.respondWith(audio?caches.open('dya-ingles-audio').then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r})
  :fetch(e.request).then(r=>{if(r.ok){const cl=r.clone();caches.open(VERSION).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
/* daily reminder (Chrome periodic background sync) */
self.addEventListener('periodicsync',e=>{if(e.tag!=='arepa-daily')return;e.waitUntil((async()=>{let m={};try{const c=await caches.open('arepa-meta');const r=await c.match('/meta');if(r)m=await r.json()}catch(x){}
 const d=new Date(),day=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');if(m.last===day(d))return;
 let A=null;try{A=await (await caches.match('avisos.json',{ignoreSearch:true})||await fetch('avisos.json')).json()}catch(x){}
 const alive=m.streak>0&&m.last===day(new Date(Date.now()-864e5));const pool=(A&&A[alive?'con_racha':'sin_racha'])||['¿Y el inglés qué, perezoso? Ven y practica.'];
 const body=pool[Math.floor(Math.random()*pool.length)].replace(/\{nombre\}/g,m.name||'parcero').replace(/\{racha\}/g,m.streak||0);
 await self.registration.showNotification('Profe Arepa',{body,icon:'icons/icon-192.png',tag:'arepa-daily'})})())});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(cs=>cs.length?cs[0].focus():self.clients.openWindow('./')))});
