// Only the public, static portal files enter this cache. Never intercept
// Auth callbacks, Supabase RPCs, attachments or arbitrary same-origin URLs.
const base=self.registration.scope;
const prefix='ipem187:shell:'+base+':';
const version=prefix+'BUILD_ID';
const assets=new Map(Object.entries(PUBLIC_ASSETS).map(([name,hash])=>[new URL(name,base).href,hash]));

async function verified(response,expected) {
  if (!response || !response.ok || response.redirected) return false;
  const hash=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===expected;
}
async function asset(url,hash) {
  // Reuse verified files across upgrades, including unchanged launcher icons.
  const previous=await caches.match(url);
  if(await verified(previous,hash))return previous;
  try {
    const hit=await fetch(url,{mode:'same-origin',cache:'only-if-cached',redirect:'error'});
    if(await verified(hit,hash))return hit;
  } catch { /* The HTTP cache was cold. */ }
  const response=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!await verified(response,hash))throw Error('Release file mismatch');
  return response;
}

// The setup page fills in exactly two public configuration values after the
// build. Compare the remaining HTML to this worker's complete static template.
async function matchesBuild(response) {
  if (response.status!==200 || response.redirected ||
      !/^text\/html(?:;|$)/i.test(response.headers.get('content-type')||'') ||
      /\b(?:private|no-store)\b/i.test(response.headers.get('cache-control')||'') ||
      /(?:cookie|authorization|\*)/i.test(response.headers.get('vary')||'')) return false;
  const source=await response.clone().text();
  const template=source
    .replace(/"https:\/\/[a-z0-9]{20}\.supabase\.co"/,'"IPEM_PROJECT_URL"')
    .replace(/"sb_publishable_[A-Za-z0-9_-]{16,200}"/,'"IPEM_PUBLIC_KEY"');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(template));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')==='SHELL_DIGEST';
}

async function publicShell() {
  // The initial navigation happened before the worker took control. Look up
  // only these clean paths in the browser HTTP cache. This mode cannot send
  // a request, even if the cache misses or the entry is stale.
  for (const url of [base,base+'index.html']) {
    try {
      const hit=await fetch(url,{mode:'same-origin',cache:'only-if-cached',redirect:'error'});
      if (await matchesBuild(hit)) return hit;
    } catch { /* A cache miss can reject or return 504, depending on the browser. */ }
  }
  // A new release may install while the old page is still open.
  const page=await fetch(base,{cache:'no-store',credentials:'omit',redirect:'error'});
  if (!await matchesBuild(page)) throw new Error('Public shell not available for this build');
  return page;
}

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const page=await publicShell();
  const ready=await Promise.all(Array.from(assets,async ([url,hash])=>[url,await asset(url,hash)]));
  const cache=await caches.open(version);
  try {
    await cache.put(base,page);
    await Promise.all(ready.map(([url,response])=>cache.put(url,response)));
  } catch(error) {
    await caches.delete(version);
    throw error;
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
async function navigation(request) {
  try {
    const response=await fetch(request);
    if (response.status<500) return response;
  } catch { /* Fall back to the verified shell installed for this version. */ }
  return await caches.match(base,{cacheName:version}) || Response.error();
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if (req.method!=='GET' || req.headers.has('authorization')) return;
  const url=new URL(req.url);
  url.hash='';
  if (url.search) return;
  if (req.mode==='navigate' && (url.href===base || url.href===base+'index.html')) {
    event.respondWith(navigation(req));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.match(url.href,{cacheName:version}).then(hit=>hit||fetch(req)));
  }
});
