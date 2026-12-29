"""Serve only a fixture build on loopback. Use real service workers and simulated public data."""
from base64 import b64decode
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from json import loads
from os import getenv
from pathlib import Path
from re import search
from shutil import copytree, which
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from pwa_assets import security_headers, wait_until

root=Path(__file__).resolve().parents[1]
dist=root/'portal/dist'
template=search("const template = '([^']+)'",(dist/'setup-pwa.html').read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)

class Static(SimpleHTTPRequestHandler):
    def end_headers(self):
        for key,value in security_headers().items():
            self.send_header(key,value)
        super().end_headers()
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.webmanifest':'application/manifest+json'}
    def log_message(self,*args): pass

@contextmanager
def host():
    with TemporaryDirectory(dir=dist) as tmp:
        copytree(dist/'pwa',tmp,dirs_exist_ok=True)
        (Path(tmp)/'index.html').write_text(html)
        config=loads((Path(tmp)/'manifest.webmanifest').read_text())
        assert config['display']=='standalone' and config['start_url']=='./'
        for icon in config['icons']:
            image=(Path(tmp)/icon['src']).read_bytes()
            assert str(int.from_bytes(image[16:20],'big'))+'x'+str(int.from_bytes(image[20:24],'big'))==icon['sizes']
        with ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory=tmp)) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try: yield 'http://127.0.0.1:'+str(server.server_port)+'/'
            finally: server.shutdown()

mock="""const realFetch=window.fetch.bind(window);
window.fetch=async (input,init)=>{
  const url=new URL(new Request(input,init).url);
  if(!url.hostname.endsWith('.supabase.co')) return realFetch(input,init);
  if(!navigator.onLine) throw Error('offline');
  if (url.pathname.endsWith('get_school_planner')) {
    const title=localStorage.mockTitle||'Geografía';
    if (title==='error') return Response.json({code:'error'},{status:400});
    if (title==='empty') return Response.json({schedule:[],calendar:[]});
    return Response.json({draft:'private-draft',
      settings:{mode:'prototype',short:'IPEM 187',city:'Córdoba',name:'Escuela',sections:{about:false},
        single_years:'6',class_shifts:{'6A':'M','3B':'T'},holiday:localStorage.vacation==='yes',history:'private-history',message_es:'private-message',draft:'private-settings'},
      faq:[{id:'f',category:'portal',title_es:'¿Sin conexión?',title_en:'Offline?',detail_es:'Copia guardada',detail_en:'Saved copy',secret:'private-faq'}],
      exams:[{id:'e',group:'1A',shift:'*',date:'2098-03-09',time:'10:00',title_es:'Inglés',title_en:'English',room:'15',teacher:'',note:'private-exam'}],schedule:Array.from({length:5},(_,day)=>({
      id:'lesson'+day,group:'1A',shift:'M',start:'08:00',end:'09:00',day:String(day),kind:'lesson',
      title_es:title,title_en:'Geography',teacher:'',room:'12',extra:'private-extra'
    })).concat([
      {id:'hide',group:'6B',shift:'T',start:'16:00',end:'17:00',day:'0',kind:'lesson',title_es:'OcultoB',title_en:'HiddenB'},
      {id:'c1',group:'6A',shift:'M',start:'13:00',end:'14:30',day:'0',kind:'contraturno',subgroup:'1',title_es:'Marco Jurídico',title_en:'Law'},
      {id:'c2',group:'6A',shift:'M',start:'13:10',end:'14:00',day:'0',kind:'contraturno',subgroup:'2',title_es:'Finanzas',title_en:'Finance'},
      {id:'p',group:'6A',shift:'M',start:'15:00',end:'16:00',day:'0',kind:'pe',title_es:'Educación Física',title_en:'Physical Education'}
    ]),calendar:[{id:'a',date:'2098-03-09',time:'10:00',title_es:'Feria',title_en:'Fair',detail_es:'',detail_en:''}]});
  }
  if(url.pathname.endsWith('get_school_notices'))return Response.json({items:[],seconds:3600});
  return Response.json([]);
}"""

def test(engine,width,url):
    profile=TemporaryDirectory(dir=dist)
    ctx=engine.launch_persistent_context(profile.name,
        executable_path=which('chromium') if engine.name=='chromium' else None,
        viewport={'width':width,'height':860},reduced_motion='reduce')
    ctx.add_init_script(mock)
    if width==360:
        ctx.add_init_script("Object.defineProperty(navigator,'userAgent',{value:'Android Chrome'})")
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    ctx.set_default_timeout(12000)
    page=ctx.new_page()
    page.goto(url)
    wait_until(page,'navigator.serviceWorker.controller!==null')
    wait_until(page,"""async()=>!!await caches.match(new URL('published-planner.json',location.href).href)""")
    if engine.name=='chromium':
        cdp=ctx.new_cdp_session(page)
        manifest=cdp.send('Page.getAppManifest')
        assert not manifest['errors'],manifest['errors']
        reasons=cdp.send('Page.getInstallabilityErrors')
        assert not reasons['installabilityErrors'],reasons
        print('Manifest',manifest['url'],'Installability',reasons)
    def snap(name):
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        if getenv('PANEL_SCREENSHOTS'):
            page.wait_for_timeout(180)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'pwa-{width}-{name}.png'))
    def open_install():
        if width<1001:
            page.click('#menuBtn')
            snap('menu')
            page.click('#nav .app-link')
        else:
            page.click('footer .app-link')
        expect(page.locator('.app-help')).to_be_visible()
        expect(page.locator('.app-saved')).to_contain_text('Córdoba')
        snap('install')
        page.keyboard.press('Escape')
    open_install()
    page.evaluate('''()=>{
      const e=new Event('beforeinstallprompt',{cancelable:true});
      e.prompt=()=>{window.usedPrompt=true};
      e.userChoice=Promise.resolve({outcome:'dismissed'});
      window.dispatchEvent(e);
    }''')
    page.click('footer .app-link')
    page.click('.app-help .primary')
    assert page.evaluate('window.usedPrompt')
    page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
    expect(page.locator('footer .app-link')).to_be_hidden()
    expect(page.locator('#quickClass,#langBtn')).to_have_count(0)
    page.click('.course-choose')
    page.click('.course-picker .primary')
    page.click('.week-link')
    expect(page.locator('#scheduleCards')).to_contain_text('Geografía')
    await_cache="""async()=>{const c=await caches.match(new URL('published-planner.json',location.href).href);return c?await c.text():''}"""
    cache=page.evaluate(await_cache)
    assert 'Geografía' in cache and 'private-' not in cache
    # A previously saved 6B must move to 6A without reusing an unrelated off-shift choice.
    page.evaluate("""() => {
        localStorage.vacation='yes';
        const key=Object.keys(localStorage).find(k=>k.endsWith('-course'));
        localStorage.setItem(key,JSON.stringify({group:'6B',shift:'T',subgroup:'2'}));
    }""")
    page.goto(url+'?holidays')
    expect(page.locator('#holiday-title')).to_be_visible()
    expect(page.locator('.course-sheet')).to_be_hidden()
    expect(page.locator('#classSelect')).to_have_value('6A')
    assert page.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('-course'))))")==dict(group='6A',shift='M')
    page.click('.course-edit')
    page.locator('.course-picker [name=year][value="1"]').check()
    page.locator('.course-picker [name=shift][value=M]').check()
    page.click('.course-picker .primary')
    wait_until(page,"""async()=>{const c=await caches.match(new URL('published-planner.json',location.href).href);return c && (await c.json()).settings.holiday===true}""")
    page.close()
    ctx.set_offline(True)
    page=ctx.new_page()
    page.goto(url+'#schedule',wait_until='domcontentloaded')
    expect(page.locator('.app-status')).to_be_visible()
    expect(page.locator('.app-status')).to_contain_text('Sin conexión')
    expect(page.locator('.app-status')).to_contain_text('Córdoba')
    expect(page.locator('#scheduleCards')).to_contain_text('Geografía')
    expect(page.locator('.top-entry')).to_be_hidden()
    expect(page.locator('#nav [data-page=about]')).to_have_attribute('data-off','')
    page.evaluate("location.hash='about'")
    expect(page.locator('#home')).to_be_visible()
    expect(page.locator('#about')).to_be_hidden()
    expect(page.locator('.holiday-note')).to_be_visible()
    expect(page.locator('#classSelect option[value="6B"],.exam-filters option[value="6B"]')).to_have_count(0)
    page.evaluate("location.hash='schedule'")
    expect(page.locator('#schedule')).to_be_visible()
    snap('offline')
    page.click('.find-trigger')
    expect(page.locator('.find-group')).to_have_count(4)
    page.fill('.find-field input','guardada')
    page.click('.find-hit[data-section=faq]')
    expect(page.locator('#faq details[open] p')).to_contain_text('Copia guardada')
    page.click('.find-trigger')
    expect(page.locator('.find-note')).to_contain_text('Sin conexión')
    page.fill('.find-field input','ocultob')
    expect(page.locator('.find-hit')).to_have_count(0)
    page.fill('.find-field input','geografia')
    expect(page.locator('.find-hit')).to_have_count(3)
    page.fill('.find-field input','ingles')
    page.click('.find-hit[data-section=exams]')
    expect(page.locator('#exams .find-target')).to_contain_text('Inglés')
    page.evaluate("location.hash='schedule'")

    expect(page.locator('#classSelect option[value="3B"]')).to_have_count(0)
    page.click('[data-shift=T]')
    page.select_option('#classSelect','3B')
    expect(page.locator('#classSelect option[value="6A"]')).to_have_count(0)
    page.click('[data-shift=M]')
    expect(page.locator('#classSelect')).to_have_value('3A')
    page.select_option('#classSelect','6A')
    page.select_option('#subgroupSelect','2')
    expect(page.locator('#scheduleCards')).to_contain_text('Finanzas')
    expect(page.locator('#scheduleCards')).to_contain_text('Educación Física')
    expect(page.locator('#scheduleCards')).not_to_contain_text('Marco Jurídico')
    page.select_option('#classSelect','1A')
    expect(page.locator('.app-status')).to_contain_text('Sin conexión')
    expect(page.locator('#scheduleCards')).to_contain_text('Geografía')
    page.evaluate("location.hash='exams'")
    expect(page.locator('.exam-next')).to_contain_text('Inglés')
    page.evaluate("location.hash='calendar'")
    expect(page.locator('#eventList')).to_contain_text('Feria')
    page.evaluate("location.hash='news'")
    expect(page.locator('#news .app-required')).to_be_visible()
    page.evaluate("location.hash='home'")
    expect(page.locator('.course-edit')).to_contain_text('1° Año A')
    expect(page.locator('#holiday-title')).to_have_text('¡Felices vacaciones!')
    page.evaluate("localStorage.vacation='no';localStorage.mockTitle='Música'")
    ctx.set_offline(False)
    expect(page.locator('.app-status')).to_be_hidden()
    expect(page.locator('.top-entry')).to_be_visible()
    page.click('.week-link')
    expect(page.locator('#scheduleCards')).to_contain_text('Música')
    page.evaluate("localStorage.mockTitle='error'")
    page.reload()
    expect(page.locator('.app-status')).to_contain_text('No se pudo actualizar')
    expect(page.locator('#scheduleCards')).to_contain_text('Música')
    expect(page.locator('.top-entry')).to_be_visible()
    page.evaluate("localStorage.mockTitle='empty'")
    page.click('.app-status button')
    expect(page.locator('#scheduleEmpty')).to_be_visible()
    wait_until(page,"""async()=>{const c=await caches.match(new URL('published-planner.json',location.href).href); return c && !(await c.text()).includes('Música')}""")
    keys=page.evaluate("""async()=>{let urls=[];for(const key of await caches.keys()){
      const c=await caches.open(key);urls.push(...(await c.keys()).map(req=>req.url))}return urls}""")
    expected=loads(search(r'Object.entries\((\{.*?\})\)',(dist/'pwa/sw.js').read_text())[1])
    assert set(keys)=={url,url+'published-planner.json',*(url+k for k in expected)}
    assert not any('/staff-' in k or '/editors-' in k for k in keys)
    assert all(k.startswith(url) and '?' not in k for k in keys),keys
    page.evaluate("""async()=>{for(const key of await caches.keys()) if(key.startsWith('ipem187:public:')) await caches.delete(key)}""")
    ctx.set_offline(True)
    page.goto(url+'index.html#schedule',wait_until='domcontentloaded')
    expect(page.locator('.app-status')).to_contain_text('No hay horarios')
    expect(page.locator('#schedule .app-required')).to_be_visible()
    expect(page.locator('#scheduleCards')).to_be_hidden()
    assert not errors,errors
    print('PASS',engine.name,width,'install help, offline search, real service worker, offline cold start, calendar, personal timetable, Spanish, reconnect, server error, empty snapshot, no private cache')
    ctx.close()
    profile.cleanup()

with host() as url,sync_playwright() as pw:
    for engine,width in [(pw.chromium,360),(pw.firefox,1280)]:
        test(engine,width,url)
