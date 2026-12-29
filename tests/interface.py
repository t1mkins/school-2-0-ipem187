"""Responsive checks on a built PWA with controllable response timing. No live API."""
from base64 import b64decode
from os import getenv
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import sync_playwright, expect
from pwa_assets import fixture

root = Path(__file__).resolve().parents[1]
template = search("const template = '([^']+)'", (root/'portal/dist/setup-pwa.html').read_text())[1]
html = b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url = 'https://school.example.org/'
mock = """
const options=new URLSearchParams(location.search);
localStorage.setItem('school2.lang',options.get('lang')||'es');
if(options.has('saved'))localStorage.setItem('ipem187-'+'x'.repeat(20)+'.supabase.co-course',JSON.stringify({group:'1A',shift:'M'}));
window.resume={};
window.calls=[];
window.fetch=async(input,init)=>{
 const req=new Request(input,init);
 const name=new URL(req.url).pathname.split('/').pop();
 calls.push(name);
 if(options.has('wait') && name==='get_school_planner' ||
    options.has('hold') && (options.has('work') ? name==='submissions' : ['publications','get_school_notices'].includes(name)) ||
    name.endsWith('.jpg'))await new Promise(resolve=>resume[name]=resolve);
 if(name==='manage_school_plan' && window.failPlan)return Response.json({code:'offline'},{status:400});
 switch(name){
  case 'get_school_planner':return Response.json({
   settings:{mode:options.has('work')?'maintenance':'prototype',sections:{},message_es:'Estamos actualizando el sitio.',message_en:'We’re updating the site.'},
   calendar:[],schedule:[],exams:[],faq:[]});
  case 'publications':return Response.json([{id:'test',published_at:'2026-12-22T15:00:00Z',version:1,
   content:{title_es:'Encuentro',body_es:'Hola',title_en:'Meeting',body_en:'Hello',media:['a'.repeat(32)+'.jpg']}}]);
  case 'get_school_notices':return Response.json({items:[],seconds:3600});
  case 'get_school_pages':return Response.json({contact:null,about:null});
  case 'token':return Response.json({user:{id:'test',email:'staff@example.org'},access_token:'fixture',refresh_token:'fixture',token_type:'bearer',expires_in:3600});
  case 'manage_school_settings':{
   const live={short:'IPEM 187',name:'School',mode:'prototype',sections:{}};
   return Response.json({live,draft:live,history:[]});
  }
  case 'my_staff_role':return Response.json(options.get('role'));
  case 'my_school_profile':return Response.json({revision:0});
  case 'manage_school_plan':case 'manage_school_notice':case 'manage_school_page':return Response.json({items:[],draft:null,published:null});
  default:return name.endsWith('.jpg') ? new Response('',{status:404}) : Response.json([]);
 }
};
"""

def check(engine,width,lang,role):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    reduced=lang=='en'
    page=browser.new_page(viewport=dict(width=width,height=780),service_workers='block',
        reduced_motion='reduce' if reduced else 'no-preference')
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:fixture(r,url,html))
    page.add_init_script(mock)
    g=page.locator
    def snap(name):
        if getenv('PANEL_SCREENSHOTS'):
            page.wait_for_timeout(340)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'ui-{width}-{lang}-{name}.png'))
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    params=f'?lang={lang}&role={role}'
    if width==360 and role=='admin':
        for route,layout in [('schedule','week'),('calendar','dates'),('exams','dates'),('home','lesson')]:
            page.goto(url+params+'&wait&saved&case='+route+'#'+route)
            expect(g('#launch')).to_have_attribute('data-layout',layout)
            page.wait_for_function("!!resume.get_school_planner")
            snap(route)
            page.evaluate("resume.get_school_planner()")
            expect(g('#launch')).to_have_count(0)
            expect(g('#'+route)).to_be_visible()
            fits()
    page.goto(url+params+'&hold#news')
    expect(g('#launch')).to_have_count(0)
    pending=g('#news .placeholder')
    expect(pending).to_be_visible()
    snap('loading')
    assert pending.evaluate("el=>el.getAnimations({subtree:true}).length>0") != reduced
    page.evaluate("resume.publications()")
    expect(g('#news .photo-pending')).to_have_count(1)
    page.wait_for_function("resume['a'.repeat(32)+'.jpg']!==undefined")
    page.evaluate("resume['a'.repeat(32)+'.jpg']()")
    expect(g('#news .photo-tile')).to_contain_text('Photo unavailable' if reduced else 'Foto no disponible')
    expect(g('#news .placeholder')).to_have_count(0)
    page.evaluate("location.hash='announcements'")
    expect(g('.notice-board .placeholder')).to_be_visible()
    page.evaluate("resume.get_school_notices()")
    expect(g('.notice-board .placeholder')).to_have_count(0)
    expect(g('.notice-board')).to_contain_text('no active notices' if reduced else 'No hay avisos')
    page.evaluate("location.hash='home'")
    expect(g('.exam-jump')).to_be_visible()
    assert g('.exam-jump').evaluate("el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)'")
    for route in ['home','schedule','calendar','exams','news','announcements','about','contact','faq']:
        page.evaluate('id=>location.hash=id',route)
        expect(g('#'+route)).to_be_visible()
        fits()
    g('.find-trigger').click()
    expect(g('.find-field input')).to_be_focused()
    if width<=620:
        # Simulate a keyboard which resizes only the visual viewport.
        page.evaluate("""()=>{
          for(const [key,value] of [['height',345],['offsetTop',32]])
            Object.defineProperty(visualViewport,key,{value,configurable:true});
          visualViewport.dispatchEvent(new Event('resize'));
        }""")
        g('.find-field input').fill('Meeting' if reduced else 'Encuentro')
        expect(g('.find-hit').first).to_be_visible()
        expect(g('.find-close .icon')).to_be_visible()
        expect(g('.find-close span')).to_be_hidden()
        page.wait_for_timeout(230)
        assert page.evaluate("""()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect();
          return box('.portal-search').height>=innerHeight-1 && box('.find-field').top>=31 &&
           box('.find-results').bottom<=378 && box('.find-results').height>120;
        }""")
        snap('keyboard')
        page.evaluate("""()=>{delete visualViewport.height;delete visualViewport.offsetTop;
          visualViewport.dispatchEvent(new Event('resize'))}""")
    page.keyboard.press('Escape')
    expect(g('.find-trigger')).to_be_focused()
    page.evaluate("""()=>{for(let i=0;i<3;i++){document.querySelector('.find-trigger').click();
      document.querySelector('.find-close').click()}}""")
    expect(g('.portal-search')).to_be_hidden()
    assert page.evaluate("calls.filter(n=>n==='publications').length===1")
    page.goto(url+params+'&work&hold')
    entry=g('.maintenance .open-staff')
    expect(entry).to_have_text('Sign in' if reduced else 'Iniciar sesión')
    def centered():
        assert entry.evaluate("""el=>Math.abs(el.getBoundingClientRect().left+el.offsetWidth/2-innerWidth/2)<2 &&
          !el.querySelector('small')""")
    centered()
    snap('work')
    entry.click()
    expect(g('#staff .sign-in')).to_be_visible()
    expect(g('#staff')).not_to_contain_text('For invited staff only' if reduced else 'Solo para personal invitado')
    if width==360:
        assert g('#staff').bounding_box()['height']<540
    snap('sign-in')
    g('#staff [name=email]').fill('staff@example.org')
    g('#staff [name=secret]').fill('fixture')
    g('#staff button[type=submit]').click()
    expect(g('.workspace .placeholder')).to_be_visible()
    page.evaluate('resume.submissions()')
    expected=('Administration' if reduced else 'Administración') if role=='admin' else ('Staff' if reduced else 'Personal')
    expect(g('#staffTitle')).to_have_text(expected)
    expect(g('.workspace .placeholder')).to_have_count(0)
    snap(role)
    for size in (320,360,375,390,414,640,768,850,851,1280):
        page.set_viewport_size(dict(width=size,height=780))
        assert page.evaluate("""()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect();
          const h=document.querySelector('.staff-head');
          return h.scrollWidth<=h.clientWidth+1 && box('#staffTitle').right<=box('.panel-find').left+1 &&
           box('#staffTitle').height<30 && (innerWidth>850 ||
           Math.abs(box('#staffTitle').left-box('.staff-head small').left)<1);
        }"""),size
    page.set_viewport_size(dict(width=width,height=780))
    if role=='admin':
        g('[data-section=academic]').click()
        page.evaluate('window.failPlan=true')
        g('[data-plan=schedule]').click()
        expect(g('#staff .feedback')).not_to_be_empty()
        expect(g('#staff .placeholder')).to_have_count(0)
        page.evaluate('window.failPlan=false')
        g('.list-heading button').click()
        expect(g('#staff .plan-desk')).to_be_visible()
    g('#staff .exit').click()
    expect(entry).to_have_text('Open my panel' if reduced else 'Abrir mi panel')
    centered()
    snap('work-signed')
    assert not errors,errors
    browser.close()
    print('PASS',engine.name,width,lang,role,'loading, error, empty, public routes, search, sign-in, title, maintenance')

if __name__ == '__main__':
    with sync_playwright() as pw:
        for engine,width,lang,role in [(pw.chromium,360,'es','admin'),(pw.chromium,390,'en','editor'),
                                       (pw.firefox,1280,'en','admin'),(pw.firefox,360,'es','editor')]:
            check(engine,width,lang,role)
