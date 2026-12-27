"""Connected first-paint checks. Hold the public planner until the test releases it."""
from base64 import b64decode
from os import getenv
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
url = 'http://127.0.0.1:8889/'
template = (root/'portal/dist/setup-pwa.html').read_text()
html = b64decode(search("const template = '([^']+)'",template)[1]).decode()
html = html.replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)

mock = """
window.attempts=0;
window.fetch=async(input,init)=>{
 const r=new Request(input,init);
 if(r.url.includes('get_school_planner')){
   window.attempts++;
   await new Promise((resolve,reject)=>{
     window.release=resolve;
     r.signal.addEventListener('abort',()=>reject(r.signal.reason),{once:true});
   });
   return Response.json({settings:{mode:window.mode,sections:{news:false},message_es:'En obras',message_en:'Updating'},
     schedule:[{id:'one',group:'1A',shift:'M',day:'0',kind:'lesson',start:'09:00',end:'10:30',title_es:'Música',title_en:'Music'}],
     calendar:[],exams:[],faq:[]});
 }
 if(r.url.includes('get_school_notices'))return Response.json({items:[],seconds:3600});
 return Response.json([]);
};
window.beforeReady=[];
function frame(){
 const root=document.documentElement;
 if(!root)return requestAnimationFrame(frame);
 if(document.querySelector('#home')&&!root.hasAttribute('data-starting'))return;
 if(document.querySelector('#home')) {
   const visible=s=>document.querySelector(s)?.getClientRects().length && getComputedStyle(document.querySelector(s)).visibility==='visible';
   beforeReady.push(!!visible('#launch') && !['#home','.mobile-dock','#nav','#news','#schedule','footer'].some(visible));
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
"""

def run(engine,width,lang,mode,reduce=False,timeout=False):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport={'width':width,'height':800},service_workers='block',
                          reduced_motion='reduce' if reduce else 'no-preference')
    page.set_default_timeout(5000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url==url else r.abort())
    page.add_init_script(f"localStorage.setItem('school2.lang','{lang}');window.mode='{mode}';"+mock)
    page.goto(url+('#news' if mode=='public' else '#schedule'))
    page.wait_for_function("typeof release==='function'")
    page.wait_for_timeout(300)
    layer=page.locator('#launch')
    expect(layer).to_be_visible()
    expect(layer.locator('.launch-title [lang="'+('es-AR' if lang=='es' else 'en')+'"]')).to_be_visible()
    expect(layer.locator('.launch-title span:visible')).to_have_count(1)
    assert page.evaluate('beforeReady.length && beforeReady.every(Boolean)'),page.evaluate('beforeReady')
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#launch').scrollWidth<=innerWidth")
    assert page.evaluate("document.querySelector('#launch').getAnimations({subtree:true}).length>0")!=reduce
    if getenv('PANEL_SCREENSHOTS'):
        page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'launch-{width}-{lang}.png'))
    if timeout:
        expect(layer).to_have_count(0,timeout=13000)
        expect(page.locator('.app-status')).to_be_visible()
        expect(page.locator('#scheduleCards')).to_be_hidden()
        page.locator('.app-status button').click()
        page.wait_for_function('attempts===2')
    page.evaluate('release()')
    expect(layer).to_have_count(0)
    if mode=='maintenance':
        expect(page.locator('.maintenance')).to_be_visible()
        expect(page.locator('#schedule')).to_be_hidden()
        expect(page.locator('.maintenance .open-staff')).to_be_visible()
    elif mode=='public':
        expect(page.locator('#home')).to_be_visible()
        expect(page.locator('#news')).to_be_hidden()
        assert page.url.endswith('#home')
    else:
        expect(page.locator('#schedule')).to_be_visible()
        expect(page.locator('#scheduleCards')).to_contain_text('Música' if lang=='es' else 'Music')
    page.locator('#langBtn').click()
    expect(page.locator('html')).to_have_attribute('lang','en' if lang=='es' else 'es-AR')
    assert not errors,errors
    print('PASS',engine.name,width,lang,mode,'reduced' if reduce else 'motion','timeout/retry' if timeout else '')
    browser.close()

with sync_playwright() as pw:
    run(pw.chromium,360,'es','public')
    run(pw.firefox,1280,'en','maintenance',True)
    run(pw.chromium,320,'en','prototype',True,True)
    run(pw.firefox,390,'es','prototype')
