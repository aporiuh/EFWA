const VERSION="0.7.1";
const ASSETS={
  "index.html": "cdbb69059314272f13b1055984dc97199d712ca2e2e9b288147017ef197320e1",
  "manifest.webmanifest": "f5dfb9ca16a540dae8e8b9cc6e205022528700172666415a48cb4464b84ec237",
  "icon-192.png": "b4f6330f9a7126cbfa677b4f61ac53ee70e0c48afe8aa1fc52b7db701a9885a8",
  "icon-512.png": "a04d22fcc9173f780fba48e733a328be0f973fdca892f0e25f08661a60bfcdb2"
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
function unavailable(){return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Scriptorium unavailable</title><h1>The study is temporarily unavailable</h1><p>The cached edition is incomplete. Reconnect, close all Scriptorium tabs or installed windows, then reopen. Do not clear website data: your manuscripts are stored separately.</p>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})}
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
