"""Check the bundled portal without real student or staff data."""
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
api="""window.fetch=async (input,init)=>{
  const path=new URL(new Request(input,init).url).pathname;
  if (path.endsWith('/get_school_planner')) {
    if(location.search==='?demo') return Response.json({schedule:null});
    if(location.search==='?offline') return Response.json({code:'offline'},{status:500});
    const entry=(start,end,title_es,title_en,kind='lesson')=>({start,end,group:'2B',shift:'T',
      day:'0',kind,room:'22',teacher:'',title_es,title_en});
    if(location.search==='?removed')return Response.json({settings:{sections:{},class_shifts:{'6B':'M'}},schedule:[]});
    if(location.search==='?fixed')return Response.json({settings:{sections:{},class_shifts:{'1A':'T'}},schedule:null});
    if(location.search==='?groups') return Response.json({settings:{sections:{},class_shifts:{'5B':'T'}},calendar:[],schedule:[
      {...entry('09:00','10:00','Educación Física','Physical Education','pe'),group:'5B'},
      {...entry('14:00','15:00','Legislación','Law','contraturno'),group:'5B',subgroup:'1'},
      {...entry('14:10','15:10','Finanzas','Finance','contraturno'),group:'5B',subgroup:'2'},
      {...entry('15:20','16:00','Matemática','Math'),group:'5B'}
    ]});
    const event=(id,time)=>({id,date:'2026-03-09',time,title_es:id,title_en:id,detail_es:'',detail_en:''});
    return Response.json({calendar:[event('AllDay',''),event('Past','10:00'),event('Future','18:00')],schedule:[
      entry('14:50','15:00','Recreo','Break','break'),
      entry('15:00','16:20','Ciencias Naturales','Natural Sciences'),
      entry('13:30','14:50','Matemática','Mathematics'),
      {...entry('10:20','12:00','Música','Music'),group:'1A',shift:'M'},
      entry('16:30','17:40','Lengua y Literatura','Language and Literature')
    ]});
  }
  if(path.endsWith('/get_school_notices'))return Response.json({seconds:3600,items:
    ['2B','2','all','1A','M','T'].map((audience,i)=>({id:'a'+i,content:{
      audience,priority:i>3?'urgent':'info',starts:'2026-02-01',
      title_es:'Aviso '+audience,title_en:'Notice '+audience,body_es:'Texto',body_en:'Text'}}))});
  return Response.json([]);
}"""

def check(engine,width):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport=dict(width=width,height=860),timezone_id='Asia/Tokyo')
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.set_default_timeout(15000)
    get=page.locator
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url.startswith(url) else r.abort())
    page.add_init_script(api)
    page.clock.install(time='2026-03-09T16:00:00Z')
    page.clock.pause_at('2026-03-09T17:25:00Z')
    def snap(name):
        page.mouse.move(0,0)
        page.wait_for_timeout(410)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll(".course-picker,.course-sheet,.course-intro,.hero-grid")].every(e=>e.scrollWidth<=e.clientWidth+1)'),name
        if getenv('PANEL_SCREENSHOTS'):
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'course-{width}-{name}.png'))
    def pick(year='2',division='B',shift='T'):
        for field,value in [('shift',shift),('year',year),('division',division)]:
            get(f'.course-picker [name={field}][value="{value}"]').check()
    page.goto(url)
    expect(get('.notice-banner .notice-lead')).to_have_count(2)
    snap('general')
    get('.course-choose').click()
    pick()
    snap('picker')
    get('.course-picker .primary').click()
    expect(get('.course-summary h2')).to_have_text('Matemática')
    expect(get('.school-clock')).to_contain_text('14:25')
    expect(get('.course-intro h1')).to_contain_text('Lunes 9 de marzo')
    expect(get('.course-status')).to_contain_text('25 min')
    expect(get('.course-next')).to_contain_text('Recreo')
    assert get('.period-progress>div').evaluate('e=>e.style.width')=='68.75%'
    expect(get('.notice-banner')).to_have_text('UrgenteTurno tardeAviso T')
    expect(get('.course-notices .notice-lead')).to_have_count(3)
    expect(get('.course-notices')).not_to_contain_text('Aviso 1A')
    expect(get('#agenda')).not_to_contain_text('Past')
    expect(get('#agenda')).to_contain_text('Future')
    def check_alignment():
        assert page.evaluate('''() => {
          const x = el => el.getBoundingClientRect().left;
          const aligned = nodes => nodes.every(el => Math.abs(x(el)-x(nodes[0])) < 1);
          const find = selector => [...document.querySelectorAll(selector)];
          const center = el => el.getBoundingClientRect().top+el.getBoundingClientRect().height/2;
          return aligned(find('.course-status,.course-summary h2,.course-summary p,.course-next'))
              && aligned(find('.course-row .course-time')) && aligned(find('.course-row div'))
              && find('.find-trigger,.top-entry').every(el=>
                  Math.abs(center(el)-center(document.querySelector('.nav-actions'))) < 1);
        }''')
    check_alignment()
    snap('today')
    if width==360:
        expect(get('.mobile-dock a[aria-current]')).to_have_text('Inicio')
        get('#menuBtn').click()
        snap('menu')
        expect(get('.menu-language,#langBtn')).to_have_count(0)
        get('#menuBtn').click()
        expect(get('#nav')).to_be_hidden()
        get('.mobile-dock a[href="#calendar"]').click()
        expect(get('.mobile-dock a[aria-current]')).to_have_text('Calendario')
        get('.mobile-dock a[href="#home"]').click()
    get('.course-sheet button.text-link').click()
    expect(get('.course-row[aria-current]')).to_contain_text('Aula 22')
    expect(get('.daily-tabs button')).to_have_count(5)
    check_alignment()
    snap('day')
    get('.daily-tabs button').nth(1).click()
    expect(get('.course-list')).to_contain_text('Sin clases')
    page.keyboard.press('Escape')
    get('.course-notices a[href="#notice-a0"]').click()
    expect(get('#notice-a0')).to_be_visible()
    page.goto(url+'#home')
    get('.week-link').click()
    expect(get('#classSelect')).to_have_value('2B')
    expect(get('[data-shift=T]')).to_have_attribute('aria-pressed','true')
    expect(get('#daySelect')).to_have_value('all')
    page.select_option('#classSelect','1A')
    page.goto(url+'#home')
    expect(get('.course-summary h2')).to_have_text('Matemática')
    get('.course-sheet button.text-link').click()
    get('.daily-panel .course-links a').last.click()
    expect(get('#daySelect')).to_have_value('0')
    expect(get('#classSelect')).to_have_value('2B')
    page.goto(url+'#home')
    page.reload()
    expect(get('.course-summary h2')).to_have_text('Matemática')
    expect(get('#langBtn')).to_have_count(0)
    expect(get('.course-summary h2')).to_have_text('Matemática')
    page.goto(url+'?groups')
    page.click('.course-edit')
    pick('5')
    expect(get('.course-picker [name=shift][value=M]')).to_be_visible()
    page.check('.course-picker [name=subgroup][value="2"]')
    snap('groups')
    page.click('.course-picker .primary')
    expect(get('.course-summary h2')).to_have_text('Finanzas')
    get('.course-sheet button.text-link').click()
    expect(get('.course-list')).to_contain_text('Educación Física')
    expect(get('.course-list')).not_to_contain_text('Legislación')
    page.keyboard.press('Escape')
    expect(get('.course-next')).to_contain_text('Matemática')
    page.reload()
    expect(get('.course-edit')).to_contain_text('Finanzas')
    snap('personal')
    page.click('.course-edit')
    pick()
    expect(get('.course-subgroups input')).to_have_count(0)
    page.click('.course-picker .primary')
    page.goto(url)
    expect(get('.course-summary h2')).to_have_text('Matemática')
    page.clock.fast_forward(25*60000+100)
    expect(get('.course-summary h2')).to_have_text('Recreo')
    expect(get('.course-status')).to_contain_text('10 min')
    check_alignment()
    snap('break')
    page.clock.fast_forward(10*60000)
    expect(get('.course-summary h2')).to_have_text('Ciencias Naturales')
    page.clock.fast_forward(85*60000)
    expect(get('.course-status')).to_contain_text('5 min')
    page.clock.fast_forward(120*60000)
    expect(get('.course-summary h2')).to_have_text('Terminó la jornada')
    expect(get('#agenda')).not_to_contain_text('Future')
    expect(get('#agenda')).to_contain_text('AllDay')
    page.clock.fast_forward(5*86400000)
    expect(get('.course-summary h2')).to_have_text('Sin clases para hoy')
    expect(get('.course-next')).to_contain_text('Lunes')
    snap('weekend')
    get('.course-edit').click()
    pick('6')
    page.keyboard.press('Escape')
    expect(get('.course-edit')).to_contain_text('2° Año B')
    get('.course-edit').click()
    pick('6')
    get('.course-picker .primary').click()
    page.reload()
    expect(get('.course-summary')).to_contain_text('No hay clases cargadas')
    expect(get('#classSelect')).to_have_value('6B')
    page.goto(url+'?demo')
    expect(get('.course-sample')).to_be_visible()
    expect(get('#home [data-i18n=upcoming]')).to_have_text('Agenda de ejemplo')
    page.goto(url+'?offline')
    expect(get('.course-summary')).to_contain_text('Horario no disponible')
    page.goto(url)
    get('.course-edit').click()
    get('.course-picker:not(.daily-panel) .text-link').click()
    page.reload()
    expect(get('.course-choose')).to_have_text('Mi curso')
    expect(get('#quickClass')).to_have_count(0)
    page.goto(url+'?fixed')
    expect(get('[data-i18n=previewShift]')).to_have_text('Turno mañana')
    expect(get('#previewClass')).to_have_text('1° Año B')
    page.click('#openPreview')
    expect(get('[data-shift=M]')).to_have_attribute('aria-pressed','true')
    expect(get('#classSelect option[value="1A"]')).to_have_count(0)
    get('[data-shift=T]').click()
    expect(get('#classSelect option[value="1A"]')).to_have_count(1)
    expect(get('[data-shift=T]')).to_have_attribute('aria-pressed','true')
    page.evaluate("localStorage.setItem('ipem187-'+'x'.repeat(20)+'.supabase.co-course',JSON.stringify({group:'6B',shift:'T',subgroup:'1'}))")
    page.goto(url+'?removed')
    expect(get('.course-edit')).to_contain_text('6° Año A · Tarde')
    expect(get('#classSelect option[value="6B"]')).to_have_count(0)
    assert page.evaluate("JSON.parse(localStorage.getItem('ipem187-'+'x'.repeat(20)+'.supabase.co-course'))")==dict(group='6A',shift='T')
    page.reload()
    expect(get('.course-edit')).to_contain_text('6° Año A · Tarde')
    page.goto(url)
    page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    page.reload()
    get('.course-choose').click()
    pick()
    get('.course-picker .primary').click()
    expect(get('.course-summary')).to_contain_text('solo en esta pestaña')
    assert not errors,errors
    browser.close()
    print('PASS',width,'picker, saved class, clock, lesson and break transitions, weekend, schedule, notices, events, Spanish, empty, offline, reset, blocked storage')

with sync_playwright() as pw:
    for engine,width in [(pw.chromium,360),(pw.firefox,1280)]:
        check(engine,width)
