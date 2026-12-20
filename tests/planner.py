"""Exercise the connected build against the planner SQL in local PGlite."""
from base64 import b64decode
from json import dumps,loads
from pathlib import Path
from re import search
from shutil import which
from subprocess import Popen,PIPE
from os import getenv
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
template=search("const template = '([^']+)'",(root/'portal/dist/setup.html').read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url='http://127.0.0.1:8787/'

def check(browser,width):
    db=Popen(['node',str(root/'tests/planner-rpc.cjs')],stdin=PIPE,stdout=PIPE,text=True)
    assert db.stdout.readline().strip()=='ready'
    def api(path,data,admin):
        if path.endswith('/token'):
            return dict(access_token='test',refresh_token='refresh',expires_in=3600,token_type='bearer',user=dict(id='admin',email='admin@example.org'))
        if path.endswith('/user'): return dict(id='admin',email='admin@example.org')
        if path.endswith('/my_staff_role'): return 'admin'
        if path.endswith(('/publications','/submissions')): return []
        assert path.endswith(('/get_school_planner','/manage_school_plan')),path
        db.stdin.write(dumps(dict(path=path,data=data,admin=admin))+'\n')
        db.stdin.flush()
        return loads(db.stdout.readline())

    errors=[]
    page=browser.new_page(viewport={'width':width,'height':820},reduced_motion='reduce')
    page.set_default_timeout(5500)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url==url else r.abort())
    page.expose_function('api',api)
    page.add_init_script("""window.fetch=async (input,init)=>{
      const r=new Request(input,init),body=await r.text();
      const data=await window.api(new URL(r.url).pathname,body?JSON.parse(body):{},r.headers.get('authorization')==='Bearer test');
      return Response.json(data,{status:data?.code?400:200});
    }""")
    page.on('dialog',lambda dialog:dialog.accept())
    get=page.locator
    def snap(name):
        if getenv('PANEL_SCREENSHOTS'):
            page.mouse.move(0,0)
            page.wait_for_timeout(250)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'planner-{width}-{name}.png'))
        assert page.evaluate("""document.documentElement.scrollWidth<=innerWidth &&
          Array.from(document.querySelectorAll('#staff,.staff-scroll,.staff-paper,.plan-form,.plan-desk,.plan-links')).every(el=>el.scrollWidth<=el.clientWidth+1)"""),name
    def fill(name,value):
        page.fill('.plan-form [name='+name+']',value)
    def save():
        get('.plan-form button[type=submit]').click()
        expect(get('.plan-review-link')).to_be_visible()
    def publish():
        get('.plan-review-link').click()
        get('.plan-confirm').click()
        expect(get('.plan-new')).to_be_visible()
        expect(get('.plan-review-link')).to_have_count(0)
    def login():
        get('.top-entry').click()
        page.fill('[name=email]','admin@example.org')
        page.fill('[name=secret]','Temporary mock')
        page.click('#staff [type=submit]')
        expect(get('[data-plan=calendar]')).to_be_visible()
    try:
        page.goto(url)
        login()
        snap('admin')
        get('[data-plan=calendar]').click()
        get('.plan-new').click()
        fill('date','2092-02-29')
        fill('time','10:30')
        fill('title_es','Feria de ciencias')
        fill('title_en','Science fair')
        fill('detail_es','Evento de ejemplo en el patio')
        fill('detail_en','Sample event in the courtyard')
        snap('event')
        save()
        assert api('/get_school_planner',{},False)['calendar'] is None
        get('.plan-list .plan-edit').click()
        fill('time','09:15')
        save()
        get('.plan-new').click()
        fill('date','2092-02-29')
        fill('time','10:30')
        fill('title_es','Taller de arte')
        fill('title_en','Art workshop')
        save()
        snap('calendar-admin')
        publish()
        expect(get('#agenda')).to_contain_text('Feria de ciencias')
        get('[data-plan=schedule]').click()
        get('.plan-examples summary').click()
        get('.plan-examples .plan-edit').first.click()
        fill('title_es','Ciencias Naturales')
        fill('title_en','Natural Sciences')
        fill('teacher','<img src=x>')
        fill('room','12')
        save()
        expect(get('#previewLessons')).not_to_contain_text('<img')
        get('.plan-list .plan-edit').click()
        fill('room','22')
        save()
        get('.plan-new').click()
        fill('start','08:00')
        fill('end','09:30')
        fill('title_es','Arte')
        fill('title_en','Art')
        get('.plan-form [type=submit]').click()
        expect(get('.plan-form [role=alert]')).to_contain_text('superpone')
        fill('start','09:05')
        fill('end','09:15')
        page.select_option('.plan-form [name=kind]','break')
        save()
        get('.plan-new').click()
        fill('start','09:15')
        fill('end','10:30')
        fill('title_es','Matemática')
        fill('title_en','Mathematics')
        fill('room','22')
        snap('lesson')
        save()
        get('.staff-scroll').evaluate('n=>n.scrollTop=0')
        snap('schedule-admin')
        publish()
        expect(get('#previewLessons')).to_contain_text('Aula 22')
        get('.plan-list .plan-edit').last.click()
        get('.plan-remove').click()
        expect(get('.plan-list .plan-item')).to_have_count(2)
        assert len(api('/get_school_planner',{},False)['schedule'])==3
        get('.plan-discard').click()
        expect(get('.plan-list .plan-item')).to_have_count(3)
        get('#staff .exit').click()
        page.reload()
        expect(get('#agenda a')).to_have_count(2)
        get('#agenda a').first.click()
        expect(get('.calendar-entry[data-selected]')).to_contain_text('09:15')
        get('.month-jump').click()
        expect(get('.month-picker select').first).to_have_value('02')
        get('.month-picker select').first.select_option('04')
        expect(get('#monthTitle')).to_contain_text('Abril')
        get('.month-picker select').first.select_option('02')
        get('.month-jump').click()
        get('.month-step').last.click()
        expect(get('#monthTitle')).to_contain_text('Marzo')
        get('.month-step').first.click()
        expect(get('#calendarGrid a')).to_have_count(1)
        get('#calendarGrid a').click()
        expect(get('.calendar-entry[data-selected]')).to_contain_text('Feria de ciencias')
        page.evaluate('window.scrollTo(0,0)')
        snap('month')
        page.click('#langBtn')
        expect(get('#eventList')).to_contain_text('Science fair')
        page.reload()
        expect(get('.calendar-entry[data-selected]')).to_contain_text('Science fair')
        page.goto(url+'#schedule')
        expect(get('#scheduleTable')).to_contain_text('Natural Sciences')
        expect(get('#scheduleCards')).to_contain_text('Mathematics')
        page.click('[data-view=detail]')
        expect(get('#scheduleCards')).to_contain_text('<img src=x>')
        expect(get('#results img')).to_have_count(0)
        expect(get('#scheduleTable')).to_contain_text('Room 22')
        snap('timetable')
        page.select_option('#daySelect','1')
        expect(get('#scheduleEmpty')).to_be_visible()
        page.click('#resetFilters')
        expect(get('#scheduleEmpty')).to_be_hidden()
        expect(get('.top-entry')).to_have_attribute('aria-label','Open my panel · Administration')
        get('.top-entry').click()
        get('[data-plan=schedule]').click()
        expect(get('.plan-list .plan-item')).to_have_count(3)
        expect(get('.plan-new')).to_contain_text('Add period')
        get('.plan-list .plan-edit').last.click()
        get('.plan-remove').click()
        publish()
        assert len(api('/get_school_planner',{},False)['schedule'])==2
        assert not errors,errors
        print('PASS',width,'calendar, multiple events, timetable, preview, filters, draft, edit, overlap, discard, publish, remove, ES/EN')
    finally:
        if errors: print('Page errors',errors)
        db.stdin.close()
        db.wait(timeout=8)
        page.close()

with sync_playwright() as pw:
    for engine,w in [(pw.chromium,360),(pw.firefox,1280)]:
        b=engine.launch(executable_path=which('chromium') if engine==pw.chromium else None)
        installer=b.new_page()
        installer.set_content((root/'portal/dist/planner-install.html').read_text())
        sql=(root/'supabase/migrations/20261220000100_planner.sql').read_text()
        assert installer.locator('#code').input_value()==sql
        installer.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}})")
        installer.click('#copy')
        assert installer.evaluate('window.copied')==sql
        installer.close()
        check(b,w)
        b.close()
