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
    const entry=(start,end,title_es,title_en,kind='lesson')=>({id:start,start,end,group:'2B',shift:'T',
      day:'0',kind,room:'22',teacher:'',title_es,title_en});
    const event=(id,time)=>({id,date:'2026-03-09',time,title_es:id,title_en:id,detail_es:'',detail_en:''});
    const date='2026-03-09';
    const changes=location.search==='?dated'?[
      {...entry('13:30','14:50','Geografía','Geography'),lesson:'13:30',date,target:date,action:'replace',teacher:'Teacher B'},
      {...entry('15:00','16:20','Ciencias Naturales','Natural Sciences'),lesson:'15:00',date,target:date,action:'cancel'},
      {...entry('16:00','17:10','Lengua y Literatura','Language and Literature'),lesson:'16:30',date,target:'2026-03-10',action:'move'}
    ]:undefined;
    return Response.json({changes,calendar:[event('AllDay',''),event('Past','10:00'),event('Future','18:00')],schedule:[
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
        for field,value in [('year',year),('division',division),('shift',shift)]:
            get(f'.course-picker [name={field}][value="{value}"]').check()
    page.goto(url)
    expect(get('.notice-banner .notice-lead')).to_have_count(2)
    snap('general')
    get('.course-choose').click()
    pick()
    snap('picker')
    get('.course-picker .primary').click()
    expect(get('.course-intro h1')).to_have_text('Matemática')
    expect(get('.course-next')).to_contain_text('35 min')
    expect(get('.course-row[aria-current]')).to_contain_text('Aula 22')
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
          return aligned(find('.course-edit,.course-status,.course-summary h1,.course-summary p,.course-next b'))
              && aligned(find('.course-row .course-time')) && aligned(find('.course-row div'))
              && getComputedStyle(document.querySelector('.course-edit')).borderBottomWidth==='0px'
              && find('.course-next b,.course-row[aria-current]').every(el=>getComputedStyle(el).boxShadow==='none');
        }''')
    check_alignment()
    snap('today')
    page.goto(url+'?dated')
    expect(get('.course-intro h1')).to_have_text('Geografía')
    expect(get('.course-summary .change-card')).to_have_count(3)
    expect(get('.course-next')).not_to_contain_text('Ciencias Naturales')
    expect(get('.course-list')).not_to_contain_text('Lengua y Literatura')
    expect(get('.course-list')).not_to_contain_text('Ciencias Naturales')
    expect(get('.course-summary')).to_contain_text('Teacher B')
    snap('dated')
    get('.course-sheet a').click()
    expect(get('.dated-notes .change-card')).to_have_count(3)
    expect(get('#scheduleCards')).to_contain_text('Geografía')
    expect(get('#scheduleCards')).not_to_contain_text('Lengua y Literatura')
    page.select_option('#daySelect','1')
    expect(get('#scheduleCards')).to_contain_text('16:00')
    expect(get('#scheduleCards')).to_contain_text('Lengua y Literatura')
    get('.dated-week button').last.click()
    expect(get('#scheduleEmpty')).to_be_visible()
    page.select_option('#daySelect','0')
    expect(get('#scheduleCards')).to_contain_text('Matemática')
    expect(get('.dated-notes')).to_be_empty()
    page.goto(url)
    expect(get('.course-intro h1')).to_have_text('Matemática')
    get('.course-notices a[href="#notice-a0"]').click()
    expect(get('#notice-a0')).to_be_visible()
    page.goto(url+'#home')
    get('.course-intro .primary').click()
    expect(get('#classSelect')).to_have_value('2B')
    expect(get('[data-shift=T]')).to_have_attribute('aria-pressed','true')
    expect(get('#daySelect')).to_have_value('all')
    page.select_option('#classSelect','1A')
    page.goto(url+'#home')
    expect(get('.course-intro h1')).to_have_text('Matemática')
    get('.course-sheet a').click()
    expect(get('#daySelect')).to_have_value('0')
    expect(get('#classSelect')).to_have_value('2B')
    page.goto(url+'#home')
    page.reload()
    expect(get('.course-intro h1')).to_have_text('Matemática')
    get('#langBtn').click()
    expect(get('.course-intro h1')).to_have_text('Mathematics')
    page.clock.fast_forward(25*60000+100)
    expect(get('.course-intro h1')).to_have_text('Break')
    expect(get('.course-next')).to_contain_text('10 min')
    check_alignment()
    snap('break')
    page.clock.fast_forward(10*60000)
    expect(get('.course-intro h1')).to_have_text('Natural Sciences')
    page.clock.fast_forward(85*60000)
    expect(get('.course-next')).to_contain_text('5 min')
    page.clock.fast_forward(120*60000)
    expect(get('.course-intro h1')).to_have_text('Classes are over')
    expect(get('#agenda')).not_to_contain_text('Future')
    expect(get('#agenda')).to_contain_text('AllDay')
    page.clock.fast_forward(5*86400000)
    expect(get('.course-intro h1')).to_have_text('No lessons today')
    expect(get('.course-next')).to_contain_text('Monday')
    snap('weekend')
    get('.course-edit').click()
    pick('6')
    page.keyboard.press('Escape')
    expect(get('.course-edit')).to_contain_text('Year 2 B')
    get('.course-edit').click()
    pick('6')
    get('.course-picker .primary').click()
    page.reload()
    expect(get('.course-summary')).to_contain_text('No lessons listed')
    expect(get('#classSelect')).to_have_value('6B')
    page.goto(url+'?demo')
    expect(get('.course-sample')).to_be_visible()
    page.goto(url+'?offline')
    expect(get('.course-summary')).to_contain_text('Timetable unavailable')
    page.goto(url)
    get('.course-edit').click()
    get('.course-picker .text-link').click()
    page.reload()
    expect(get('.course-choose')).to_have_text('My class')
    expect(get('#quickClass')).to_be_visible()
    page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    page.reload()
    get('.course-choose').click()
    pick()
    get('.course-picker .primary').click()
    expect(get('.course-summary')).to_contain_text('solo en esta pestaña')
    assert not errors,errors
    browser.close()
    print('PASS',width,'picker, saved class, clock, lesson and break transitions, weekend, schedule, notices, events, ES/EN, empty, offline, reset, blocked storage')

with sync_playwright() as pw:
    for engine,width in [(pw.chromium,360),(pw.firefox,1280)]:
        check(engine,width)
