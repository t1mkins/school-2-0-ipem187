"""Count actual HTTP transfers including worker traffic. Pass new and old ZIPs to test an upgrade."""
from base64 import b64decode
from collections import Counter
from json import loads
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from re import search
from shutil import which
from subprocess import check_output
from sys import argv
from threading import Thread
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from pwa_assets import security_headers, wait_until

dist = Path(__file__).resolve().parents[1]/'portal/dist'
types = {'svg':'image/svg+xml','css':'text/css','woff2':'font/woff2','html':'text/html; charset=utf-8','png':'image/png','webmanifest':'application/manifest+json','js':'application/javascript'}

def package(path=None):
    if path:
        with ZipFile(path) as archive:
            files = {name:archive.read(name) for name in archive.namelist()}
    else:
        files = {str(f.relative_to(dist/'pwa')):f.read_bytes() for f in (dist/'pwa').rglob('*') if f.is_file()}
        encoded = search("const template = '([^']+)'",(dist/'setup-pwa.html').read_text())[1]
        files['index.html'] = b64decode(encoded).replace(b'IPEM_PROJECT_URL',b'https://'+b'x'*20+b'.supabase.co').replace(b'IPEM_PUBLIC_KEY',b'sb_publishable_'+b'x'*25)
    return files

def compress(data):
    return check_output(['node','-e',"""const z=require('node:zlib');
    process.stdout.write(z.brotliCompressSync(require('node:fs').readFileSync(0),
      {params:{[z.constants.BROTLI_PARAM_QUALITY]:5}}))"""], input=data)

class Static(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def do_GET(self):
        name = self.path.split('?')[0][1:] or 'index.html'
        if name not in self.server.files:
            self.send_error(404)
            return
        raw = self.server.files[name]
        br = 'br' in self.headers.get('accept-encoding','') and not name.endswith('.png')
        data = compressed[raw] if br else raw
        etag = '"'+sha256(data).hexdigest()+'"'
        fresh = self.headers.get('if-none-match')==etag
        self.server.log.append((name,0 if fresh else len(data),self.headers.get('cookie')))
        self.send_response(304 if fresh else 200)
        for key,value in security_headers(self.server.files['vercel.json']).items():
            self.send_header(key,value)
        self.send_header('Cache-Control','public, max-age=31536000, immutable' if '/' in name else 'public, max-age=0, must-revalidate')
        self.send_header('Content-Type',types[name.split('.')[-1]])
        self.send_header('Vary','Accept-Encoding')
        self.send_header('ETag',etag)
        if br: self.send_header('Content-Encoding','br')
        if not fresh: self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        if not fresh: self.wfile.write(data)

# Playwright request interception disables the HTTP cache. Stub only the API
# inside the page so both the browser cache and worker run on real HTTP.
mock = """
const nativeFetch=window.fetch.bind(window);
window.fetch=async(input,init)=>{
  const url=new URL(new Request(input,init).url);
  if(url.origin===location.origin)return nativeFetch(input,init);
  if(url.pathname.endsWith('get_school_planner'))return Response.json({schedule:[],calendar:[],settings:{mode:'prototype',sections:{}}});
  if(url.pathname.endsWith('get_school_notices'))return Response.json({items:[],seconds:3600});
  return Response.json([]);
};
"""

def cached(page,files):
    if files is new:
        policy=security_headers(files['vercel.json'])['Content-Security-Policy']
        assert page.evaluate("async()=> (await caches.match('./')).headers.get('content-security-policy')")==policy
    assert page.evaluate("""async()=>{const r=await caches.match('./');
        if(!r)return null;
        const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
        return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    }""")==sha256(files['index.html']).hexdigest()
    paths=page.evaluate("""async()=>{const keys=(await caches.keys()).filter(k=>k.startsWith('ipem187:shell:'));
      if(keys.length!==1)return [];
      const requests=await (await caches.open(keys[0])).keys();
      return requests.map(r=>r.url)
    }""")
    if files is new or b'Object.entries({' in files['sw.js']:
        manifest=loads(search(rb'Object.entries\((\{.*?\})\)',files['sw.js'])[1])
        assert set(paths)=={base,*(base+k for k in manifest)}
        assert not any('/staff-' in k or '/editors-' in k for k in paths)
    else:
        assert len(paths)==6 and all(k.startswith(base) and '?' not in k for k in paths)

def revisit(page):
    server.log=[]
    page.reload()
    page.wait_for_selector('#launch',state='detached')
    cached(page,new)
    static=[name for name,n,_ in server.log if n and '/' in name]
    assert not static,static
    print('PASS repeat navigation, no static bundle transferred')

def install(browser,files,suffix='',count=1):
    server.log=[]
    server.files=files
    ctx=browser.new_context(viewport={'width':360 if browser.browser_type.name=='chromium' else 1280,'height':800})
    ctx.add_init_script(mock)
    ctx.add_cookies([{'url':base,'name':'fixture','value':'test'}])
    page=ctx.new_page()
    page.goto(base+suffix)
    wait_until(page,'navigator.serviceWorker.controller!==null',timeout=12000)
    cached(page,files)
    pages=[row for row in server.log if row[0]=='index.html']
    print(browser.browser_type.name,'old' if files is old else 'new',suffix or '/', 'html', [row[1] for row in pages], 'total',sum(row[1] for row in server.log))
    if files is new or b'Object.entries({' in files['sw.js']:
        assert not any('/staff-' in path or '/editors-' in path for path,_,_ in server.log)
        bundles=Counter(name for name,n,_ in server.log if n and '/' in name)
        assert bundles and max(bundles.values())==1,bundles
    assert len(pages)==count and all(not r[2] for r in pages[1:]), pages
    return page

def upgrade(page):
    server.files=new
    server.log=[]
    page.evaluate("""async()=>{
      const reg=await navigator.serviceWorker.ready;
      window.changed=false;
      navigator.serviceWorker.addEventListener('controllerchange',()=>window.changed=true,{once:true});
      await reg.update();
    }""")
    wait_until(page,"window.changed && navigator.serviceWorker.controller.state==='activated'",timeout=12000)
    cached(page,new)
    pages=[row for row in server.log if row[0]=='index.html']
    assert len(pages)==1 and not pages[0][2],pages
    page.context.set_offline(True)
    response=page.reload()
    # Firefox's debug protocol may attempt to decompress the worker's
    # already-decoded body again. Check the real document and the cached bytes.
    assert response.from_service_worker and response.status==200
    page.wait_for_selector('.app-status',state='visible')
    assert page.locator('meta[name=ipem-version]').get_attribute('content')=='1.99.9'
    assert page.locator('#langBtn,#quickClass,#paperClass').count()==0
    assert page.locator('html').get_attribute('lang')=='es-AR'
    cached(page,new)
    print('PASS update from previous release, clean fallback, offline reload')
    page.context.close()

def reject_mixed_release(browser,asset=False):
    # A partially uploaded build must not replace the working offline version.
    page=install(browser,new)
    # Deploy just the worker of a build that expects another HTML digest.
    worker=new['sw.js'].replace(b"const version=prefix+'",b"const version=prefix+'next-")
    digest=search(rb'"assets/public-[^"]+":"([a-f0-9]{64})"' if asset else rb"'([a-f0-9]{64})'",worker)[1]
    worker=worker.replace(digest,b'0'*64)
    compressed[worker]=compress(worker)
    server.files={**new,'sw.js':worker}
    page.evaluate('''async()=>{
      const reg=await navigator.serviceWorker.ready;
      window.rejected=false;
      reg.addEventListener('updatefound',()=>{
        const next=reg.installing;
        next.onstatechange=()=>{if(next.state==='redundant')window.rejected=true};
      });
      await reg.update();
    }''')
    wait_until(page,'window.rejected',timeout=10000)
    cached(page,new)
    print('PASS mismatched', 'CSS' if asset else 'HTML', 'rejected, working cache preserved')
    page.context.close()

new=package(argv[1] if len(argv)>1 else None)
old=package(argv[2]) if len(argv)>2 else None
compressed={data:compress(data) for files in (new,old or {}) for name,data in files.items() if not name.endswith('.png')}
with ThreadingHTTPServer(('127.0.0.1',0),Static) as server,sync_playwright() as pw:
    base=f'http://127.0.0.1:{server.server_port}/'
    Thread(target=server.serve_forever,daemon=True).start()
    for engine in [pw.chromium,pw.firefox]:
        browser=engine.launch(executable_path=which('chromium') if engine==pw.chromium else None)
        for path in ('','index.html','#schedule','?fixture=uncached'):
            page=install(browser,new,path,2 if '?' in path else 1)
            if not path: revisit(page)
            page.context.close()
        reject_mixed_release(browser)
        reject_mixed_release(browser,asset=True)
        if old:
            upgrade(install(browser,old))
        browser.close()
    server.shutdown()
