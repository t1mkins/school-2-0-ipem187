"""Use an isolated browser origin, synthetic records and the generated PWA policy."""
from base64 import b64decode, b64encode
from hashlib import sha256
from os import getenv
from re import findall, search, sub
from shutil import which
from subprocess import check_output
from sys import argv
from zipfile import ZipFile
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
from pwa_assets import dist, fixture, security_headers, wait_until

origin='https://portal.example.org/'
project='https://'+'x'*20+'.supabase.co'
report=getenv('PWA_REPORT_ONLY')=='1'
policy='Content-Security-Policy'+('-Report-Only' if report else '')
headers=security_headers().copy()
if len(argv)>1:
    with ZipFile(argv[1]) as archive:
        raw=archive.read('index.html').decode()
        assert security_headers(archive.read('vercel.json'))==headers
        endpoint=search('name="ipem-project" content="([^"]+)"',raw)[1]
        assert "connect-src 'self' "+endpoint+';' in headers[policy]
        for path in archive.namelist():
            if path!='index.html':
                assert archive.read(path)==(dist/path).read_bytes()
else:
    raw=b64decode(search("const template = '([^']+)'",(dist.parent/'setup-pwa.html').read_text())[1]).decode()
# Never use a project's address or key in the test browser.
html=sub(r'name="ipem-project" content="[^"]+"',f'name="ipem-project" content="{project}"',raw)
html=sub(r'name="ipem-key" content="[^"]+"','name="ipem-key" content="sb_publishable_'+'x'*25+'"',html)
headers[policy]=sub(r'https://[a-z0-9]{20}\.supabase\.co',project,headers[policy])
assert headers['X-Frame-Options']=='DENY' and headers['Referrer-Policy']=='no-referrer'
assert headers['X-Content-Type-Options']=='nosniff' and 'geolocation=()' in headers['Permissions-Policy']
scripts=findall('<script>([\\s\\S]*?)</script>',html)
hashes=["'sha256-"+b64encode(sha256(code.encode()).digest()).decode()+"'" for code in scripts]
assert len(hashes)==2 and "script-src 'self' "+' '.join(hashes)+';' in headers[policy]
assert "frame-ancestors 'none'" in headers[policy] and "object-src 'none'" in headers[policy]
assert 'unsafe-eval' not in headers[policy]
jpeg=check_output(['magick','-size','24x24','xc:#ffd246','jpeg:-'])
pdf=b'%PDF-1.4\n% Test\n%%EOF\n'
story=dict(title_es='Patio',title_en='Courtyard',body_es='Prueba',body_en='Test',media=['a'*32+'.jpg','b'*32+'.pdf'])
data={'publications':[dict(id='demo',published_at='2026-12-22T15:00:00Z',version=1,content=story)],
      'get_school_planner':dict(settings=dict(mode='prototype',sections={}),calendar=[],schedule=[]),
      'get_school_notices':dict(items=[],seconds=3600),'get_school_pages':dict(contact=None,about=None)}

def check(engine,width):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport={'width':width,'height':820},service_workers='block')
    page.set_default_timeout(7500)
    unexpected=[]
    requests=set()
    def route(r):
        url=r.request.url
        if url==origin:
            return r.fulfill(body=html,content_type='text/html',headers=headers)
        if url==origin+'__local_csp':
            return r.fulfill(status=204)
        if url.startswith(project+'/'):
            req=r.request
            assert not req.headers.get('referer')
            cors={'Access-Control-Allow-Origin':origin[:-1],'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
                  'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','*')}
            if req.method=='OPTIONS':return r.fulfill(status=204,headers=cors)
            name=urlsplit(url).path.split('/')[-1]
            requests.add(name)
            if name.endswith('.jpg'):return r.fulfill(body=jpeg,content_type='image/jpeg',headers=cors)
            if name.endswith('.pdf'):return r.fulfill(body=pdf,content_type='application/pdf',headers=cors)
            return r.fulfill(json=data.get(name,[]),headers=cors)
        if not url.startswith(origin):
            unexpected.append(urlsplit(url).hostname)
            return r.abort()
        return fixture(r,origin,html)
    page.route('**/*',route)
    page.add_init_script("""window.violations=[];
      document.addEventListener('securitypolicyviolation',e=>violations.push([e.effectiveDirective,e.disposition]))""")
    page.goto(origin+'#news')
    page.wait_for_selector('#launch',state='detached')
    wait_until(page,"document.querySelector('#news .photo-tile img')?.naturalWidth===24")
    page.locator('#news .photo-tile').first.click()
    wait_until(page,"document.querySelector('.photo-frame img')?.naturalWidth===24")
    page.click('.photo-close')
    with page.expect_download() as dl:
        page.click('#news .story-documents button')
    assert dl.value.path().read_bytes()==pdf
    page.click('.top-entry')
    expect(page.locator('#staff [name=email]')).to_be_visible()
    assert {'get_school_planner','publications','a'*32+'.jpg','b'*32+'.pdf'} <= requests
    assert not unexpected,unexpected
    assert page.evaluate('violations')==[],page.evaluate('violations')
    # A benign, unlisted script acts as a positive control for the fixture.
    page.evaluate("""()=>{const tag=document.createElement('script');
      tag.textContent='window.testMarker=true';document.head.append(tag)}""")
    wait_until(page,'violations.length>0')
    assert page.evaluate('!!window.testMarker')==report
    assert page.evaluate('violations[0][1]')==('report' if report else 'enforce')
    browser.close()
    print('PASS',engine.name,width,policy,'launch, API without referrer, photo, gallery, PDF, login form, policy control')

with sync_playwright() as pw:
    check(pw.chromium,360)
    check(pw.firefox,1280)
