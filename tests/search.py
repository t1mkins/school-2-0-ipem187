"""Exercise the built public finder with local public response fixtures."""
from base64 import b64decode
from os import getenv
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
template=search("const template = '([^']+)'",(root/'portal/dist/setup.html').read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url='https://school.example.org/'
api="""window.calls=0;
window.fetch=async (input,init)=>{
  calls++;
  const path=new URL(new Request(input,init).url).pathname;
  const subject={title_es:'Matemática', title_en:'Mathematics'};
  const sitting={...subject,group:'5B',shift:'T',time:'14:00',room:'12',teacher:'',date:'2093-03-12'};
  const lesson={...subject,day:'2',kind:'lesson',group:'5B',shift:'T',start:'14:00',end:'15:00',room:'12',teacher:''};
  if(path.endsWith('get_school_planner')) {
    if(location.search==='?empty') return Response.json({schedule:null,exams:null,calendar:null});
    return Response.json({draft:[{title_es:'privado'}],
      schedule:[{...lesson,day:'0',group:'1A'},lesson,
        {...lesson,day:'4',title_es:'Marco Jurídico',title_en:'Law',kind:'contraturno',subgroup:'1'},
        {...lesson,day:'4',title_es:'Finanzas',title_en:'Finance',kind:'contraturno',subgroup:'2'}],
      exams:[{...sitting,id:'old',date:'2001-01-01',title_es:'privado'},{...sitting,id:'one',group:'5',shift:'*'},
        {...sitting,id:'two',title_es:'Historia',title_en:'History'}],
      calendar:[{id:'a',date:'2093-02-10',time:'',title_es:'Inicio',title_en:'Start',detail_es:'',detail_en:''},
        {id:'b',date:'2093-03-11',time:'10:00',title_es:'Olimpíada de Matemática',title_en:'Mathematics contest',detail_es:'Patio',detail_en:'Yard'}]});
  }
  if(path.endsWith('get_school_notices')) return Response.json({seconds:3600,items:[
    {id:'n',content:{title_es:'Apoyo de Matemática',title_en:'Mathematics tutoring',priority:'info',audience:'5B',starts:'2020-01-01',body_es:'Traé el libro',body_en:'Bring a book'}}]});
  if(path.endsWith('publications')) return Response.json(Array.from({length:23},(_,i)=>({
    id:'story'+i,published_at:'2026-02-01T09:00:00Z',content:{title_es:i?'Taller '+i:'Semana de Matemática',
    title_en:i?'Workshop '+i:'Mathematics week',body_es:'Álgebra y geometría',body_en:'Algebra and geometry'}})));
  return Response.json([]);
}"""
def check(engine,width):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport=dict(width=width,height=820))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(4500)
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url.startswith(url) else r.abort())
    page.add_init_script(api)
    page.add_init_script("""localStorage.setItem('ipem187-'+'x'.repeat(20)+'.supabase.co-course',JSON.stringify({group:'5B',shift:'T',subgroup:'1'}))""")
    g=page.locator
    box=g('.find-field input')
    def snap(name):
        if getenv('PANEL_SCREENSHOTS'):
            page.mouse.move(0,0)
            page.wait_for_timeout(380)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'search-{width}-{name}.png'))
    def look(query):
        g('.find-trigger').click()
        expect(box).to_be_focused()
        box.fill(query)
    def hit(key):
        return g('.find-hit[data-section='+key+']').first
    page.goto(url)
    expect(g('.exam-jump')).to_contain_text('Matemática')
    snap('home')
    g('.find-trigger').click()
    snap('start')
    expect(g('.find-group')).to_have_count(5)
    g('.find-suggestions button').first.click()
    expect(box).to_have_value('Matemática')
    g('.find-clear').click()
    calls=page.evaluate('calls')
    box.press_sequentially('matematica')
    expect(g('.find-group')).to_have_count(5)
    expect(g('.find-hit')).to_have_count(6)
    expect(hit('schedule')).to_contain_text('Mi curso')
    snap('results')
    assert page.evaluate('calls')==calls
    box.fill('privado')
    expect(g('.find-empty')).to_contain_text('Sin coincidencias')
    g('.find-clear').click()
    box.fill('matematica 5b')
    hit('schedule').click()
    expect(g('#schedule .find-target')).to_be_visible()
    expect(g('#daySelect')).to_have_value('2')
    expect(g('#classSelect')).to_have_value('5B')
    if width==360:
        expect(g('#scheduleCards .find-target .lesson-details').first).to_have_text('Aula 12')
    snap('schedule')
    look('finanzas')
    box.press('Enter')
    expect(g('#subgroupSelect')).to_have_value('2')
    expect(g('#schedule .find-target').last).to_contain_text('Finanzas')
    assert page.evaluate("JSON.parse(localStorage.getItem('ipem187-'+'x'.repeat(20)+'.supabase.co-course')).subgroup")=='1'
    look('matemática')
    hit('exams').click()
    expect(g('.exam-list .find-target')).to_contain_text('Matemática')
    expect(g('.exam-filters input[type=date]')).to_have_value('2093-03-12')
    look('patio')
    hit('calendar').click()
    expect(g('#event-b')).to_be_visible()
    expect(g('#event-b')).to_have_attribute('data-selected','')
    snap('calendar')
    page.evaluate("location.hash='announcements'")
    g('.notice-filters select[name=course]').select_option('1A')
    look('libro')
    hit('avisos').click()
    expect(g('#notice-n')).to_be_visible()
    look('geometria')
    expect(hit('news').locator('.find-snippet mark')).to_have_text('geometría')
    snap('snippet')
    g('.find-group[data-section=news]').click()
    expect(g('.find-hit')).to_have_count(20)
    g('.find-more').click()
    expect(g('.find-hit')).to_have_count(23)
    hit('news').click()
    expect(g('.story-reader')).to_be_visible()
    g('.reader-back').click()
    expect(g('.story-reader')).not_to_be_visible()
    page.keyboard.press('/')
    expect(box).to_be_focused()
    page.keyboard.press('Escape')
    expect(box).not_to_be_visible()
    expect(g('#langBtn')).to_have_count(0)
    look('matematica')
    expect(g('.find-hit')).to_have_count(6)
    expect(hit('calendar')).not_to_contain_text('Mathematics contest')
    snap('reopen')
    box.fill('zzzz')
    expect(g('.find-empty')).to_contain_text('Sin coincidencias')
    g('.find-close').click()
    for size in (320,360,390,768,1001,1024,1091,1221,1280,1321,1440):
        page.set_viewport_size(dict(width=size,height=820))
        assert page.evaluate("""() => {
          const rect=s=>document.querySelector(s).getBoundingClientRect();
          return document.documentElement.scrollWidth<=innerWidth && rect('.brand').height<70 &&
            rect('.nav-actions').right<=innerWidth && (innerWidth<=1000 || rect('#nav').right<=rect('.nav-actions').left+1)
        }"""),size
    page.goto(url+'?empty')
    look('matematica')
    expect(g('.find-group[data-section=schedule]')).to_have_count(0)
    assert not errors,errors
    print('PASS',engine.name,width,'public search, five sections, ranking, Spanish, no fetch, links, filters, keyboard, pagination, empty, layout')
    browser.close()

with sync_playwright() as pw:
    check(pw.chromium,360)
    if not getenv('CHROMIUM_ONLY'): check(pw.firefox,1280)
