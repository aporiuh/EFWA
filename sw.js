const VERSION="0.10.11";
const ASSETS={
  "SOUND-CREDITS.txt": "c4e318a36d229f60e455bc34e3accf2bf9318c6a8b2ab54ed1cf619bf6a0e36d",
  "icon-192.png": "0501f048df443d3f31778bac74c57963503d65bd747c871b1cdaca01c2c0738d",
  "icon-512.png": "c4a9257d834932dc3a93ee37debfda7f3c3419481e694c2faf0afe5d879ce403",
  "index.html": "bcebd1abbdc38c4bcec9ce30b427b85f7a26f9f96bdfa3dd9f94bd3337d1c59e",
  "manifest.webmanifest": "3e680fdf538920c1426d5c93cb8d54c2fcaa6ec7fddfe9c64369989b891b3d87",
  "sounds/bell.mp3": "672df66fa112638f86b285433ca5ebcc060153ea673a7e950d9ea0c718444c46",
  "sounds/key-01.mp3": "bb37edcbddcfa73e29780d5dbe9cacf8378366de242082bc75c56284a10f63aa",
  "sounds/key-02.mp3": "0a97a653f67725719e4c7c976874966ec29fc821c36a19287f7b898d46735f0c",
  "sounds/key-03.mp3": "5851f868183542f7853fcb0d49f15b389dbfeadcf5a3e6babf177230f5f0825d",
  "sounds/key-04.mp3": "7693f8cbe230f1d416bc6e01bdc1c3a7ed0b31680e192b65d6ddcde5f4329f89",
  "sounds/key-05.mp3": "067d53cd5b9df3f93e1f3ec694cdb2a9c7e797677b1265f79bc6264e9c696627",
  "sounds/key-06.mp3": "297c2ada894ad5cb9a0b295b28b1f83998c8e98762b09715dee47c71eee615f2"
};
// Versioned, scope-isolated static cache. No manuscript data or IndexedDB access.
const ROOT=new URL(self.registration.scope);
const PREFIX='scriptorium-shell:'+ROOT.href+':';
const CACHE=PREFIX+VERSION+':'+ASSETS['index.html'].slice(0,16);
const url=name=>new URL(name,ROOT).href;
async function verified(name){
 const r=await fetch(url(name),{cache:'no-store',credentials:'same-origin',redirect:'error'});
 if(!r.ok)throw Error('Cannot cache '+name);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==ASSETS[name])throw Error('Edition mismatch: '+name);
 return r;
}
self.addEventListener('install',e=>{e.waitUntil((async()=>{
 // Verify every file before touching a cache; mixed/partial deployments cannot install.
 const entries=await Promise.all(Object.keys(ASSETS).map(async n=>[n,await verified(n)]));
 const c=await caches.open(CACHE);await Promise.all(entries.map(([n,r])=>c.put(url(n),r)));
 // Deliberately no skipWaiting: the old edition remains until all controlled clients close.
})());});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
 // No clients.claim, no reload and no database mutation.
 const names=await caches.keys();await Promise.all(names.filter(n=>n.startsWith(PREFIX)&&n!==CACHE).map(n=>caches.delete(n)));
})());});
async function cached(name){const c=await caches.open(CACHE);let r=await c.match(url(name));if(r)return r;
 // Recover an evicted asset only if it belongs to this exact edition.
 r=await verified(name);await c.put(url(name),r.clone());return r;
}
function unavailable(){return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>The Cheveret unavailable</title><h1>The study is temporarily unavailable</h1><p>The cached edition is incomplete. Reconnect, close all Cheveret tabs or installed windows, then reopen. Do not clear website data: your manuscripts are stored separately.</p>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})}
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==ROOT.origin)return;
 const route=u.pathname===ROOT.pathname||u.pathname===new URL('index.html',ROOT).pathname;
 if(r.mode==='navigate'&&route){e.respondWith(cached('index.html').catch(unavailable));return;}
 const name=Object.keys(ASSETS).find(n=>u.pathname===new URL(n,ROOT).pathname);
 if(name)e.respondWith(cached(name).catch(()=>new Response('Edition asset unavailable',{status:503})));
});
self.addEventListener('message',e=>{if(e.data?.type!=='SCRIPTORIUM_STATUS'||!e.ports[0])return;e.waitUntil((async()=>{
 let ready=false;try{if(e.data.repair===true)await Promise.all(Object.keys(ASSETS).map(cached));const c=await caches.open(CACHE);ready=(await Promise.all(Object.keys(ASSETS).map(n=>c.match(url(n))))).every(Boolean);}catch{}
 e.ports[0].postMessage({version:VERSION,ready});
})());});
