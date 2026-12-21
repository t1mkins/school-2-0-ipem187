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
        assert path.endswith(('/get_school_planner','/manage_school_plan','/upload','/get_school_pages','/manage_school_page','/get_school_notices','/manage_school_notice')),path
        db.stdin.write(dumps(dict(path=path,data=data,admin=admin))+'\n')
        db.stdin.flush()
        return loads(db.stdout.readline())

    errors=[]
    page=browser.new_page(viewport={'width':width,'height':820},reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url==url else r.abort())
    page.expose_function('api',api)
    page.add_init_script("""window.fetch=async (input,init)=>{
      const r=new Request(input,init);
      const path=new URL(r.url).pathname;
      if (path.startsWith('/storage/v1/object/')) {
        const name=path.split('/').pop();
        window.files??=new Map();
        if (r.method==='POST') {
          const file=Array.from((await r.formData()).values()).find(x=>x instanceof Blob);
          await window.api('/upload',{name,type:file.type},r.headers.get('authorization')==='Bearer test');
          files.set(name,file);
          return Response.json({Key:name});
        }
        return new Response(files.get(name));
      }
      const body=await r.text();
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
          Array.from(document.querySelectorAll('#staff,.staff-scroll,.staff-paper,.plan-form,.plan-desk,.plan-links,.notice-board,.notice-card,.notice-controls,.school-form,.school-links,.school-page')).every(el=>el.scrollWidth<=el.clientWidth+1)"""),name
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
        check_pages(page,snap,api)
        check_notices(page,snap,api)
        get('[data-section=home]').click()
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
        get('#calendar .month-step').last.click()
        expect(get('#monthTitle')).to_contain_text('Marzo')
        get('#calendar .month-step').first.click()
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
        check_changes(page,snap,api)
        assert not errors,errors
        print('PASS',width,'calendar, multiple events, timetable, preview, filters, draft, edit, overlap, discard, publish, remove, ES/EN')
    finally:
        if errors: print('Page errors',errors)
        db.stdin.close()
        db.wait(timeout=8)
        page.close()

def check_pages(page,snap,api):
    get=page.locator
    def fill(key,value):
        get('.school-form [name='+key+']').fill(value)
    def publish():
        get('.school-form [type=submit]').click()
        expect(get('#staff .staff-paper>.feedback')).to_have_text('Página publicada.')
    get('[data-school=about]').click()
    expect(get('.school-form input[type=file]')).to_have_count(1)
    fill('title_es','Aprender en comunidad')
    fill('body_es','Ejemplo · Compartimos proyectos de ciencia y arte con las familias.')
    get('.school-save').click()
    expect(get('.school-heading')).to_contain_text('Borrador')
    assert api('/get_school_pages',{},False)['about'] is None
    get('.school-form [type=submit]').click()
    expect(get('.school-form [role=alert]')).to_contain_text('ambos idiomas')
    fill('title_en','Learning together')
    fill('body_en','Sample · We share science and art projects with families.')
    png=page.evaluate("""()=>{const c=document.createElement('canvas'); c.width=800;c.height=450;
      const g=c.getContext('2d');g.fillStyle='#fff4c6';g.fillRect(0,0,800,450);g.fillStyle='#ffce36';
      g.fillRect(35,35,730,380);g.fillStyle='#781333';g.font='60px Georgia';g.fillText('IPEM 187',245,217);
      g.font='25px Georgia';g.fillText('Ejemplo · Sample',304,268);return c.toDataURL().split(',')[1]}""")
    sample=dict(name='example.png',mimeType='image/png',buffer=b64decode(png))
    get('.school-form input[type=file]').set_input_files([sample]*7)
    expect(get('.school-form .file-status')).to_have_text('El máximo es 6 fotos.')
    get('.school-form input[type=file]').set_input_files(sample)
    expect(get('.school-form .file-row')).to_have_count(1)
    get('.staff-scroll').evaluate('n=>n.scrollTop=0')
    snap('school-form')
    get('.school-see').click()
    expect(get('.school-preview')).to_contain_text('Aprender en comunidad')
    get('.school-preview').get_by_text('English').click()
    expect(get('.school-preview')).to_contain_text('Learning together')
    page.keyboard.press('Escape')
    expect(get('.school-form')).to_be_visible()
    publish()
    expect(get('#about .school-copy')).to_contain_text('Aprender en comunidad')
    fill('title_es','Cambio privado')
    get('.school-save').click()
    expect(get('.school-heading')).to_contain_text('Borrador')
    expect(get('#about .school-copy')).not_to_contain_text('Cambio privado')
    get('[data-school=contact]').click()
    fill('address','Calle de ejemplo 187, Córdoba')
    fill('phone','+54 (351) 555-0100')
    fill('phone2','351 555 0101')
    fill('email','secretaria@example.org')
    fill('hours_es','Lunes a viernes de 8 a 16 h')
    fill('hours_en','Monday to Friday, 8 am to 4 pm')
    fill('instagram','https://example.org/')
    get('.school-form [type=submit]').click()
    expect(get('.school-form [role=alert]')).to_contain_text('Instagram')
    fill('instagram','https://www.instagram.com/example/')
    get('.staff-scroll').evaluate('n=>n.scrollTop=0')
    snap('contact-edit')
    publish()
    get('#staff .exit').click()
    page.goto(url+'#about')
    expect(get('#about .school-page img')).to_have_count(1)
    expect(get('#about .panel')).to_be_hidden()
    snap('about')
    get('#about .photo-tile').click()
    expect(get('.photo-view')).to_be_visible()
    page.keyboard.press('Escape')
    page.goto(url+'#contact')
    expect(get('#contact .school-page')).to_be_visible()
    expect(get('#contact a[href^="tel:"]')).to_have_count(2)
    expect(get('#contact a[href^="tel:"]').first).to_have_attribute('href','tel:+543515550100')
    expect(get('#contact a[href^="mailto:"]')).to_have_attribute('href','mailto:secretaria@example.org')
    expect(get('#contact a[target="_blank"]')).to_have_attribute('rel','noopener noreferrer')
    expect(get('#contact .school-page')).not_to_contain_text('Facebook')
    snap('contact')
    page.click('#langBtn')
    expect(get('#contact .school-page')).to_contain_text('Monday to Friday')
    expect(get('#about .school-page')).to_contain_text('Learning together')
    page.reload()
    expect(get('#contact .school-page')).to_contain_text('Office hours')
    page.click('#langBtn')
    get('.top-entry').click()
    get('[data-school=about]').click()
    expect(get('.school-form [name=title_es]')).to_have_value('Cambio privado')
    get('.school-discard').click()
    expect(get('.school-form [name=title_es]')).to_have_value('Aprender en comunidad')
    get('.school-withdraw').click()
    expect(get('#about .school-page')).to_have_count(0)
    assert api('/get_school_pages',{},False)['contact']['email']=='secretaria@example.org'
    get('#staff .exit').click()
    page.goto(url+'#home')
    get('.top-entry').click()
    print('PASS ES/EN school and contact, photo upload, preview, draft isolation, publication, input validation, phone/email/social links, withdrawal')

def check_notices(page,snap,api):
    get=page.locator
    expect(get('[data-section=avisos]')).to_be_visible()
    get('.create-notice').click()
    form=get('.notice-form')
    form.locator('[name=priority]').select_option('urgent')
    form.locator('[name=audience]').select_option('2B')
    expect(form.locator('[name=pinned]')).to_be_hidden()
    for key,value in dict(title_es='Cambio de aula',body_es='Ejemplo · Nos vemos en el aula 12.',
                          title_en='Room change',body_en='Sample · Meet in room 12.').items():
        form.locator('[name='+key+']').fill(value)
    get('.staff-scroll').evaluate('n=>n.scrollTop=0')
    snap('notice-form')
    form.locator('[name=ends]').fill('2000-01-01')
    form.locator('[type=submit]').click()
    expect(form.locator('[role=alert]')).to_contain_text('finalización')
    form.locator('[name=ends]').fill('')
    png=page.evaluate('''()=>{const c=document.createElement('canvas'); const g=c.getContext('2d');
      g.fillStyle='#ffce36';g.fillRect(0,0,300,150);g.fillStyle='#781333';g.font='32px Georgia';
      g.fillText('IPEM 187 · 2° B',38,86);return c.toDataURL().split(',')[1]}''')
    form.locator('input[type=file]').first.set_input_files(dict(name='demo.png',mimeType='image/png',buffer=b64decode(png)))
    expect(get('.file-row')).to_have_count(1)
    form.locator('input[type=file]').last.set_input_files(dict(name='demo.pdf',mimeType='application/pdf',buffer=b'%PDF-1.4'))
    expect(get('.file-row')).to_have_count(2)
    form.get_by_text('Guardar borrador').click()
    expect(get('.notice-list')).to_contain_text('Borrador')
    assert api('/get_school_notices',{},False)['items']==[]
    get('.notice-list .actions button').first.click()
    form.locator('[type=submit]').click()
    expect(get('.notice-lead')).to_contain_text('Cambio de aula')
    expect(get('.notice-list')).to_contain_text('Vigente')
    snap('notice-admin')
    get('.notice-list .actions button').first.click()
    form.locator('[name=title_es]').fill('Sin publicar')
    form.get_by_text('Guardar borrador').click()
    expect(get('.notice-list')).to_contain_text('Sin publicar')
    expect(get('.notice-lead')).not_to_contain_text('Sin publicar')
    get('.notice-discard').click()
    expect(get('.notice-list')).not_to_contain_text('Sin publicar')
    get('#staff .exit').click()
    snap('notice-home')
    get('.notice-lead').click()
    expect(get('.notice-card')).to_be_visible()
    expect(get('.notice-card img')).to_have_count(1)
    get('.notice-card .photo-tile').click()
    expect(get('.photo-view')).to_be_visible()
    page.keyboard.press('Escape')
    with page.expect_download() as dl: get('.notice-card .story-documents button').click()
    assert dl.value.path().read_bytes().startswith(b'%PDF-')
    page.evaluate('scrollTo(0,0)')
    snap('notice-public')
    get('.notice-filters [name=course]').select_option('2A')
    expect(get('.notice-board')).to_contain_text('No hay avisos')
    get('.notice-filters [name=course]').select_option('2')
    expect(get('.notice-card')).to_be_visible()
    page.click('#langBtn')
    expect(get('.notice-card')).to_contain_text('Year 2 B')
    expect(get('.notice-card')).to_contain_text('Room change')
    page.reload()
    expect(get('.notice-card')).to_be_visible()
    page.click('.top-entry')
    get('[data-section=avisos]').click()
    get('.notice-withdraw').click()
    expect(get('.notice-lead')).to_have_count(0)
    get('.notice-list .actions button').first.click()
    form.locator('[name=priority]').select_option('reminder')
    form.locator('[name=audience]').select_option('T')
    form.locator('[name=pinned]').check()
    form.locator('[name=starts]').fill('2099-01-01')
    expect(form.locator('[type=submit]')).to_contain_text('Schedule notice')
    form.locator('[type=submit]').click()
    expect(get('.notice-list')).to_contain_text('Scheduled')
    get('.notice-controls select').select_option('live')
    expect(get('.notice-list')).to_contain_text('No notices')
    get('.notice-controls select').select_option('planned')
    expect(get('.notice-list')).to_contain_text('Scheduled')
    expect(get('.notice-lead')).to_have_count(0)
    get('.notice-list .actions button').first.click()
    form.locator('[name=starts]').fill('2020-01-01')
    form.locator('[type=submit]').click()
    expect(get('.notice-lead')).to_contain_text('Reminder')
    get('#staff .exit').click()
    get('.notice-filters [name=shift]').select_option('M')
    expect(get('.notice-board')).to_contain_text('No notices match')
    get('.notice-filters [name=shift]').select_option('T')
    expect(get('.notice-card')).to_be_visible()
    page.click('#langBtn')
    page.click('.top-entry')
    get('[data-plan=avisos]').click()
    get('.notice-delete').click()
    expect(get('.notice-list')).to_contain_text('No hay avisos')
    expect(get('.notice-lead')).to_have_count(0)
    get('#staff .exit').click()
    page.goto(url+'#home')
    page.click('.top-entry')
    print('PASS notices, dates, filters, photos, PDF, draft, publish, edit, discard, withdraw, delete, direct link, ES/EN')

def check_rollover(browser,width):
    # Simulate a missing module followed by a one-second day boundary.
    page=browser.new_page(viewport={'width':width,'height':820})
    page.set_default_timeout(6000)
    page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html') if r.request.url==url else r.abort())
    page.add_init_script('''window.fetch=async (input,init)=>{
      const path=new URL(new Request(input,init).url).pathname;
      if(path.endsWith('/get_school_notices')){
        if(!localStorage.testRollover) return Response.json({code:'PGRST202'},{status:404});
        if(window.called) return Response.json({items:[],seconds:3600});
        window.called=true;
        const content={priority:'important',audience:'all',pinned:true,starts:'2026-01-01',
          ends:'2026-01-01',title_es:'<img src=x>',body_es:'Ejemplo'};
        return Response.json({items:[{id:'example',content}],seconds:1});
      }
      return Response.json(path.endsWith('/get_school_planner')?{}:[]);
    }''')
    page.goto(url+'#announcements')
    expect(page.locator('#announcements .listing')).to_be_visible()
    page.evaluate('localStorage.testRollover=1')
    page.reload()
    expect(page.locator('.notice-card')).to_contain_text('<img src=x>')
    expect(page.locator('.notice-card img')).to_have_count(0)
    page.select_option('.notice-filters [name=course]','1A')
    page.select_option('.notice-filters [name=shift]','T')
    expect(page.locator('.notice-card')).to_be_visible()
    expect(page.locator('.notice-board')).to_contain_text('No hay avisos vigentes')
    expect(page.locator('.notice-lead')).to_have_count(0)
    expect(page.locator('#announcements .listing')).to_be_hidden()
    page.close()
    print('PASS',width,'missing migration, whole-school notices, plain text, daily expiry')


def check_changes(page,snap,api):
    from datetime import date,timedelta
    now=date.fromisoformat(page.evaluate("new Date().toLocaleDateString('sv-SE',{timeZone:'America/Argentina/Cordoba'})"))
    mon=now-timedelta(days=now.weekday())
    get=page.locator
    def publish():
        get('.change-review').click()
        get('.change-confirm').click()
        expect(get('.changes-desk')).to_be_visible()
        expect(get('.change-review')).to_have_count(0)
    def save():
        get('.change-form [type=submit]').click()
        expect(get('.change-review')).to_be_visible()
    def value(key,text):
        get(f'.change-form [name={key}]').fill(text)
    def mode(action):
        get('.change-form [name=action]').select_option(action)
    def public():
        return api('/get_school_planner',{},False)
    base=public()['schedule']
    get('.plan-dated').click()
    get('.change-new').click()
    value('date',str(mon))
    mode('replace')
    value('teacher','Teacher B')
    value('room','30')
    snap('substitution')
    save()
    assert not public()['changes']
    publish()
    expect(get('.dated-notes')).to_contain_text('Teacher B')
    expect(get('#scheduleTable')).to_contain_text('Teacher B')
    get('.change-edit').click()
    mode('move')
    value('start','08:45')
    value('end','09:10')
    get('.change-form [type=submit]').click()
    expect(get('.change-form [role=alert]')).to_contain_text('Overlaps')
    value('target',str(mon+timedelta(days=8)))
    value('start','10:00')
    value('end','11:00')
    snap('move')
    save()
    assert public()['changes'][0]['action']=='replace'
    get('.change-review').click()
    snap('review')
    get('.change-confirm').click()
    expect(get('.changes-desk')).to_be_visible()
    expect(get('.change-review')).to_have_count(0)
    assert public()['schedule']==base
    get('#staff .exit').click()
    expect(get('.dated-notes')).to_contain_text('Rescheduled')
    expect(get('#scheduleEmpty')).to_be_visible()
    get('.dated-week button').last.click()
    expect(get('#scheduleCards')).to_contain_text('10:00')
    expect(get('#scheduleTable')).to_contain_text('Natural Sciences')
    page.click('[data-view=week]')
    page.click('#langBtn')
    expect(get('.dated-notes')).to_contain_text('Cambio de horario')
    expect(get('#results img')).to_have_count(0)
    snap('changed-week')
    get('.dated-week button').last.click()
    expect(get('#scheduleTable')).to_contain_text('07:45')
    expect(get('.dated-notes')).to_be_empty()
    get('.dated-week .text-link').click()
    get('.top-entry').click()
    if not get('.plan-dated').is_visible():
        get('[data-plan=schedule]').click()
    get('.plan-dated').click()
    get('.change-edit').click()
    mode('cancel')
    save()
    publish()
    expect(get('.dated-notes')).to_contain_text('Clase suspendida')
    get('.change-remove').click()
    expect(get('.change-review')).to_be_visible()
    get('.change-discard').click()
    expect(get('.change-review')).to_have_count(0)
    expect(get('.change-edit')).to_be_visible()
    get('.change-remove').click()
    publish()
    final=public()
    assert final['schedule']==base and not final['changes'], final
    expect(get('#scheduleTable')).to_contain_text('07:45')
    print('PASS dated changes, draft, substitute, overlap, reschedule, week navigation, cancellation, discard, restore')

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
        installer.set_content((root/'portal/dist/avisos-install.html').read_text())
        sql=(root/'supabase/migrations/20261220000200_notices.sql').read_text()
        assert installer.locator('#code').input_value()==sql
        installer.click('#copy')
        assert installer.evaluate('window.copied')==sql
        installer.set_content((root/'portal/dist/escuela-install.html').read_text())
        sql=(root/'supabase/migrations/20261220000300_school_pages.sql').read_text()
        assert installer.locator('#code').input_value()==sql
        installer.click('#copy')
        assert installer.evaluate('window.copied')==sql
        installer.set_content((root/'portal/dist/changes-install.html').read_text())
        sql=(root/'supabase/migrations/20261221000100_timetable_changes.sql').read_text()
        assert installer.locator('#code').input_value()==sql
        installer.click('#copy')
        assert installer.evaluate('window.copied')==sql
        installer.close()
        check_rollover(b,w)
        check(b,w)
        b.close()
