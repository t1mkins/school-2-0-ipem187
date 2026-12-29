"""Guest entry, transient staff stylesheet failure and mobile reversals."""
from base64 import b64decode
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import expect,sync_playwright
from pwa_assets import fixture

dist=Path(__file__).resolve().parents[1]/'portal/dist'
url='https://school.example.org/portal/'
html=b64decode(search("const template = '([^']+)'",(dist/'setup-pwa.html').read_text())[1]).decode()
html=html.replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)

def check(engine,reduce):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport={'width':360,'height':800},service_workers='block',
                          reduced_motion='reduce' if reduce else 'no-preference')
    page.set_default_timeout(6000)
    requests=[]
    failures=[]
    def route(r):
        requests.append(r.request.url)
        if '/staff-' in r.request.url and r.request.url.endswith('.css') and not failures:
            failures.append(r.request.url)
            return r.abort()
        return fixture(r,url,html)
    page.route('**/*',route)
    page.add_init_script("""window.fetch=async(input,init)=>{
      const path=new URL(new Request(input,init).url).pathname;
      if(path.endsWith('get_school_planner'))return Response.json({calendar:[],schedule:[]});
      if(path.endsWith('get_school_notices'))return Response.json({items:[],seconds:3600});
      return Response.json([]);
    }""")
    page.goto(url)
    expect(page.locator('#launch')).to_have_count(0)
    assert not any('/staff-' in name or '/editors-' in name for name in requests)
    page.evaluate("""()=>{const menu=document.querySelector('#menuBtn');menu.click();menu.click()}""")
    expect(page.locator('#menuBtn')).to_have_attribute('aria-expanded','false')
    for _ in range(2):
        page.click('#menuBtn')
        expect(page.locator('#menuBtn')).to_have_attribute('aria-expanded','true')
        page.click('#menuBtn')
        expect(page.locator('#menuBtn')).to_have_attribute('aria-expanded','false')
    page.locator('.top-entry').click()
    expect(page.locator('.staff-error')).to_be_visible()
    page.locator('.staff-error .primary').click()
    expect(page.locator('#staff [name=email]')).to_be_visible()
    page.keyboard.press('Escape')
    expect(page.locator('#staff')).to_be_hidden()
    expect(page.locator('#langBtn')).to_have_count(0)
    page.locator('.top-entry').click()
    expect(page.locator('#staffTitle')).to_have_text('Ingreso del personal')
    page.click('#staff .exit')
    expect(page.locator('#staff')).to_be_hidden()
    expect(page.locator('.top-entry')).to_be_focused()
    assert not any('/editors-' in name for name in requests)
    assert requests.count(failures[0])==2
    print('PASS',engine.name,'guest, menu reversal, CSS retry, sign-in open/close, Spanish, focus, reduced=',reduce)
    browser.close()

with sync_playwright() as pw:
    check(pw.chromium,False)
    check(pw.firefox,True)
