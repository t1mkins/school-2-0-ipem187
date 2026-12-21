// Only the public, static portal files enter this cache. Never intercept
// Auth callbacks, Supabase RPCs, attachments or arbitrary same-origin URLs.
const base=self.registration.scope;
const prefix='ipem187:shell:'+base+':';
const version=prefix+'81faf3532e088dbb';
const assets=['manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable.png','apple-touch-icon.png']
  .map(file=>new URL(file,base).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  const page=await fetch(base,{cache:'no-store',credentials:'omit',redirect:'error'});
  if (!page.ok || !page.headers.get('content-type')?.includes('text/html') ||
      !(await page.clone().text()).includes('name="ipem-public-shell"')) throw new Error('Public shell not available');
  await cache.put(base,page);
  await cache.addAll(assets.map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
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
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.match(url.href,{cacheName:version}).then(hit=>hit||fetch(req)));
  }
});
