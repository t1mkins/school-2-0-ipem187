"""Browser tests for the portable generator and client. No real Auth or project."""
from functools import partial
from base64 import b64decode
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
from os import getenv
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

def check(browser, origin, width):
    page = browser.new_page(viewport={'width':width, 'height':820},accept_downloads=True)
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror",lambda e: errors.append(str(e)))
    prompts = []
    def respond_dialog(d):
        prompts.append(d.message)
        if 'sin guardar' in d.message:
            d.dismiss()
        else:
            d.accept()
    page.on('dialog',respond_dialog)
    get = page.locator
    def tab(name):
        return get(f'#staff [data-section={name}]')
    def fits():
        assert page.evaluate("""document.documentElement.scrollWidth<=innerWidth &&
          Array.from(document.querySelectorAll('#staff,.staff-paper,.staff-scroll,.staff-rail,.rail-menu,.notebook,.totals,.record,.story-form')).every(el=>el.scrollWidth<=el.clientWidth+1)
          && document.querySelector('#staff').clientHeight===innerHeight""")
    posts = []
    drafts = []
    admin = False
    verified = []
    removed = []
    delete_error = None
    staff_error = None
    revoked = False
    changes = []
    invitations = []
    invite_status = 'sent'
    members = [
        dict(account_id='staff', email='admin@example.org', assigned_role='admin', confirmed=True, is_self=True),
        dict(account_id='two', email='biblioteca@example.org', assigned_role='editor', confirmed=True, is_self=False),
        dict(account_id='three', email='docencia@example.org', assigned_role=None, confirmed=False, is_self=False),
    ]
    def snap(name):
        if getenv('PANEL_SCREENSHOTS'):
            page.mouse.move(0,0)
            page.wait_for_timeout(500)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'panel-{width}-{name}.png'))
    token = 'mock-invitation-' + 'a'*32
    link = 'https://'+'x'*20+'.supabase.co/auth/v1/verify?token='+token+'&type=invite&redirect_to=https%3A%2F%2Fexample.org'

    def respond(url, method, data, authorization):
        path = urlparse(url).path
        response = []
        if path.endswith(('/manage_school_plan','/manage_school_page','/manage_school_notice')):
            assert admin and not revoked and data['action']=='read'
            return dict(items=[],draft=None,published=None)
        if path.endswith('/get_school_pages'): return dict(about=None,contact=None)
        if path.endswith('/get_school_notices'): return dict(items=[],seconds=3600)
        if path.endswith('/get_school_planner'):
            return dict(calendar=None,schedule=None)
        if path.endswith('/publications'):
            response = posts if 'archived_at=is.null' not in url else [x for x in posts if not x['archived_at']]
        elif path.endswith('/token') or path.endswith('/verify'):
            if path.endswith('/verify'):
                assert method=='POST'
                verified.append(data)
            response = {'access_token':'mock','refresh_token':'mock','expires_in':3600,
                        'token_type':'bearer','user':{'id':'staff','email':'invite@example.org'}}
        elif path.endswith('/auth/v1/user'):
            response = {'id':'staff','email':'invite@example.org'}
        elif path.endswith('/my_school_profile'): return dict(revision=0)
        elif path.endswith('/my_staff_role'):
            response = None if revoked else 'admin' if admin else 'editor'
        elif path=='/functions/v1/invite-staff':
            assert admin and not revoked and method=='POST' and authorization=='Bearer mock'
            assert set(data)=={'email','role'} and data['role'] in ['admin','editor']
            invitations.append(data)
            if invite_status in ['sent','role_pending']:
                members.append(dict(account_id='new'+str(len(invitations)),email=data['email'],
                    assigned_role=data['role'] if invite_status=='sent' else None,confirmed=False,is_self=False))
            return {'status':invite_status,'http':{'sent':200,'role_pending':202,'smtp':422,'missing':404,'limited':429}.get(invite_status,502)}
        elif path.endswith('/list_staff_accounts'):
            assert admin
            if staff_error:
                return {'code':staff_error,'message':'Rejected'}
            response = members
        elif path.endswith('/change_staff_role'):
            assert admin and method=='POST'
            person=next(m for m in members if data['account_id']==m['account_id'])
            assert not person['is_self'] and data['expected_email']==person['email']
            if data['expected_role']!=person['assigned_role']:
                return {'code':'P0001','message':'Conflict'}
            person['assigned_role']=data['new_role']
            changes.append(data['new_role'])
        elif path.endswith('/submissions'):
            if method == 'POST':
                drafts.append({**data,'id':'new'})
            if method == 'PATCH':
                drafts[0].update(data)
            response = drafts if method=='GET' else {'id':'new'}
        elif path.endswith('/publish_news'):
            assert data['draft_id']=='new'
            item=drafts.pop()
            if item.get('publication_id'):
                assert posts[0]['id']==item['publication_id'] and item['base_version']==posts[0]['version']
                posts[0]['content']=item['content']
                posts[0]['version']+=1
            else:
                posts.append({'id':'sample','version':1,'published_at':'2027-03-11T20:00:00Z',
                              'archived_at':None,'content':item['content']})
            response = 'sample'
        elif path.endswith('/delete_news_draft'):
            assert admin and data=={'draft_id':drafts[0]['id'],'expected_content':drafts[0]['content']}
            removed.append(drafts.pop()['id'])
        elif path.endswith('/delete_news'):
            assert admin and data=={'news_id':posts[0]['id'],'expected_version':posts[0]['version']}
            if delete_error:
                return {'code':delete_error,'message':'Rejected'}
            removed.append(posts.pop(0)['id'])
        elif path.endswith('/set_news_archived'):
            assert admin
            posts[0]['archived_at']='now' if data['archive'] else None
            posts[0]['version']+=1
        elif not path.endswith('/logout'):
            raise AssertionError(path)
        return response
    page.expose_function('mockApi',respond)
    page.add_init_script('''window.storeMock=new Map();window.downloads=[];window.fetch = async (input, init) => {
      const request = new Request(input,init);
      if (new URL(request.url).hostname !== 'x'.repeat(20) + '.supabase.co') throw new Error('Unexpected URL');
      const path=new URL(request.url).pathname;
      if(path.startsWith('/storage/v1/object/')) {
        const name=path.split('/').pop();
        if(request.method==='POST') {
          if(window.failUpload) return Response.json({error:'Test error',message:'Test error'},{status:400});
          const fields=await request.formData();
          const file=Array.from(fields.values()).find(x=>x instanceof Blob);
          if(!file || storeMock.has(name) || (name.endsWith('.jpg') && file.type!=='image/jpeg')) throw Error('Invalid upload');
          storeMock.set(name,file);
          return Response.json({Key:name});
        }
        downloads.push(name);
        if(name===window.failRead) {
          window.failRead=null;
          return Response.json({message:'Unavailable'},{status:403});
        }
        if(window.pausePhotos && name.endsWith('.jpg')) await window.pausePhotos;
        return new Response(storeMock.get(name));
      }
      const body = await request.text();
      const data = await window.mockApi(request.url,request.method,body ? JSON.parse(body) : {},request.headers.get('authorization'));
      return Response.json(data,{status:data?.http || (data?.code ? 400 : 200)});
    }''')
    page.route('https://**',lambda r:r.abort())
    page.goto(origin+'setup.html')
    page.click('#invites summary')
    source=(Path(__file__).resolve().parents[1]/'supabase/functions/invite-staff/index.ts').read_text()
    assert get('#edge').input_value()==source
    page.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedSource=text}}})")
    page.click('#storage summary')
    page.click('#copySQL')
    assert page.evaluate('window.copiedSource')==(Path(__file__).resolve().parents[1]/'supabase/migrations/20261218000500_news_media.sql').read_text()
    page.click('#storage summary')
    page.click('#copy')
    assert page.evaluate('window.copiedSource')==source
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw new Error('blocked')}}")
    page.click('#copy')
    expect(get('#copied')).to_contain_text('вручную')
    assert get('#edge').evaluate('n=>n.selectionStart===0 && n.selectionEnd===n.value.length')
    page.click('#invites summary')
    page.fill('#url','https://'+'x'*20+'.supabase.co')
    page.fill('#key','sb_secret_invalid')
    page.click('form button')
    assert 'sb_publishable_' in get('#result').inner_text()
    page.fill('#key','sb_publishable_'+'x'*25)
    with page.expect_download() as dl:
        page.click('form button')
    assert dl.value.suggested_filename=='index.html'
    dl.value.save_as(folder/'index.html')
    html=(folder/'index.html').read_text()
    assert 'invite-staff' in html and 'SUPABASE_SERVICE_ROLE_KEY' not in html and 'Deno.serve' not in html
    page.reload()
    page.set_input_files('#previous',folder/'index.html')
    expect(get('#url')).to_have_value('https://'+'x'*20+'.supabase.co')
    expect(get('#key')).to_have_value('sb_publishable_'+'x'*25)
    page.goto(origin+'index.html#news')
    expect(get('#news .feed')).to_contain_text('Todavía')
    expect(get('footer .open-staff')).to_have_count(0)
    expect(get('.foot-links a')).to_have_count(8)
    expect(get('#news .open-staff')).to_contain_text('Iniciar sesión')
    for locale in ('es','en'):
        for size in (320,360,390,768,1001,1181,1221,1280,1440):
            page.set_viewport_size({'width':size,'height':820})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("header .nav").scrollWidth<=document.querySelector("header .nav").clientWidth+1'), (size,locale)
        page.set_viewport_size({'width':width,'height':820})
        if width==360:
            page.click('#menuBtn')
            expect(get('#nav')).to_be_visible()
        expect(get('#nav a')).to_have_count(9)
        expect(get('#nav .open-staff')).to_have_count(0)
        expect(get('.top-entry .icon')).to_be_visible()
        get('.top-entry').click()
        if width==360:
            expect(get('#menuBtn')).to_have_attribute('aria-expanded','false')
        expect(get('#staffTitle')).to_have_text('Ingreso del personal' if locale=='es' else 'Staff sign-in')
        get('#staff .exit').click()
        page.click('#langBtn')
    get('#news .open-staff').click()
    get('#staff').get_by_text('Tengo una invitación').click()
    page.fill('[name=email]','invite@example.org')
    for invalid in [link.replace('x'*20,'z'*20),link.replace('type=invite','type=recovery'),
                    link+'&token=other',link.replace('verify','unexpected'),'not a link']:
        page.fill('[name=secret]',invalid)
        page.click('#staff [type=submit]')
        expect(get('#staff .feedback')).to_contain_text('Copiá el enlace')
        assert not verified
        assert get('[name=secret]').input_value()==''
    page.fill('[name=secret]',link)
    page.click('#staff [type=submit]')
    expect(get('[name=password]')).to_be_visible()
    assert verified[0]['type']=='invite' and verified[0]['token_hash']==token
    assert 'email' not in verified[0] and 'redirect_to' not in verified[0]
    assert token not in page.url and token not in page.content()
    assert not page.evaluate("Object.keys(localStorage).some(k=>k.startsWith('ipem187-'))")
    expect(get('[name=remember]')).to_be_visible()
    if not origin.startswith('http'):
        expect(get('[name=remember]')).to_be_disabled()
        expect(get('.remember-device')).to_contain_text('archivo local')
    page.fill('[name=password]','Example local test')
    page.fill('[name=repeat]','Example local test')
    page.click('#staff [type=submit]')
    expect(get('#staffTitle')).to_have_text('Redacción')
    assert page.evaluate("Object.keys(localStorage).some(k=>k.startsWith('ipem187-'))")==origin.startswith('http')
    expect(tab('archive')).to_have_count(0)
    expect(tab('team')).to_have_count(0)
    expect(get('.invite-start')).to_have_count(0)
    expect(get('#staff [data-plan]')).to_have_count(0)
    expect(get('.notebook')).to_be_visible()
    fits()
    get('#staff').get_by_text('Nueva noticia').click()
    page.fill('[name=title_es]','Título de prueba')
    page.fill('[name=body_es]','<img src=x>')
    tab('home').click()
    assert 'sin guardar' in prompts[-1]
    expect(get('[name=title_es]')).to_have_value('Título de prueba')
    page.click('#staff [type=submit]')
    expect(get('[name=title_en]')).to_be_visible()
    assert not drafts and not posts
    page.fill('[name=title_en]','Test title')
    page.fill('[name=body_en]','Text')
    if width==360:
        get('.editor-languages').get_by_text('Español').click()
    fits()
    get('.story-form').get_by_text('Vista previa').click()
    expect(get('.proof')).to_contain_text('<img src=x>')
    assert not drafts and get('.proof img').count()==0
    get('.proof-tabs').get_by_text('English').click()
    expect(get('.proof')).to_contain_text('Test title')
    page.keyboard.press('Escape')
    expect(get('[name=body_es]')).to_have_value('<img src=x>')
    get('#staff').get_by_text('Guardar borrador').click()
    expect(get('#staff .remove')).to_have_count(0)
    get('#staff').get_by_text('Título de prueba').click()
    page.click('#staff [type=submit]')
    expect(get('#staff .feedback')).to_have_text('Noticia publicada.')
    assert get('#staff').get_by_text('Retirar').count()==0
    expect(get('#news .feed')).to_contain_text('<img src=x>')
    assert get('#news .feed img').count()==0
    expect(get('.record .remove')).to_have_count(0)
    expect(get('.record .actions button')).to_have_count(1)
    tab('account').click()
    get('#staff').get_by_text('Cerrar sesión').click()
    expect(get('#staffTitle')).to_have_text('Ingreso del personal')
    page.click('#staff .exit')
    get('#news .read').click()
    expect(get('#reader-title')).to_have_text('Título de prueba')
    expect(get('.reader-page p')).to_have_text('<img src=x>')
    expect(get('.reader-page img')).to_have_count(0)
    get('.reader-bar .lang').click()
    expect(get('#reader-title')).to_have_text('Test title')
    page.keyboard.press('Escape')
    expect(get('.story-reader')).to_be_hidden()
    expect(get('#news .read')).to_be_focused()
    expect(get('#news .feed')).to_contain_text('Test title')
    admin=True
    get('#news .open-staff').click()
    get('#staff').get_by_text('I have an invitation').click()
    page.fill('[name=email]','different@example.org')
    page.fill('[name=secret]',link)
    page.click('#staff [type=submit]')
    expect(get('#staff .feedback')).to_contain_text('does not match')
    assert not get('[name=password]').count()
    get('#staff').get_by_text('I have a code').click()
    page.fill('[name=email]','invite@example.org')
    page.fill('[name=secret]','00000000')
    page.click('#staff [type=submit]')
    expect(get('[name=password]')).to_be_visible()
    assert verified[-1]['token']=='00000000' and verified[-1]['email']=='invite@example.org'
    page.click('#staff .exit')
    page.wait_for_function("!document.querySelector('#staff[open]') && !!document.querySelector('#staff [name=secret]')")
    get('#news .open-staff').click()
    page.fill('[name=email]','admin@example.org')
    page.fill('[name=secret]','Admin local test')
    if origin.startswith('http'):
        get('[name=remember]').uncheck()
    page.click('#staff [type=submit]')
    get('.total[data-list=news]').click()
    get('#staff').get_by_text('Unpublish').click()
    expect(get('#news .feed')).to_contain_text('No news')
    get('.record .remove').click()
    expect(get('.confirm-delete')).to_contain_text('Delete permanently')
    get('.confirm-delete').get_by_text('Cancel').click()
    get('.record-title').click()
    get('#staff').get_by_text('Save in archive').click()
    expect(get('#staff .feedback')).to_have_text('Changes saved in archive.')
    expect(get('#news .feed')).to_contain_text('No news')
    get('#staff').get_by_text('Restore').click()
    expect(get('#news .feed')).to_contain_text('Test title')
    fits()
    content={'title_es':'¡Bienvenidos a School 2.0!','title_en':'Welcome to School 2.0!',
             'body_es':'Estamos probando el nuevo portal escolar del IPEM 187. Pronto podrás consultar noticias y horarios.',
             'body_en':'We are testing the school portal.'}
    get('#staff .exit').click()
    expect(get('.top-entry')).to_have_attribute('aria-label','Open my panel · Administration')
    posts[0]['content']=content.copy()
    page.goto(origin+'index.html#story-sample')
    page.reload()
    expect(get('#reader-title')).to_have_text('Welcome to School 2.0!')
    get('.reader-back').click()
    expect(get('#news')).to_be_visible()
    page.goto(origin+'index.html#story-removed')
    expect(get('#reader-title')).to_contain_text('no longer available')
    get('.reader-back').click()
    expect(get('#news')).to_be_visible()
    page.goto(origin+'index.html#home')
    home_story=get('#home .feed .read')
    home_story.scroll_into_view_if_needed()
    before=page.evaluate('scrollY')
    home_story.click()
    expect(get('#reader-title')).to_have_text('Welcome to School 2.0!')
    page.go_back()
    expect(home_story).to_be_focused()
    assert abs(page.evaluate('scrollY')-before)<3
    page.goto(origin+'index.html#news')
    expect(get('#news .feed')).to_contain_text('Welcome')
    page.click('#langBtn')
    expect(get('#news .open-staff')).to_contain_text('Iniciar sesión')
    snap('public')
    page.evaluate("window.scrollTo(0,document.documentElement.scrollHeight)")
    snap('footer')
    page.evaluate("window.scrollTo(0,0)")
    posts.append({'id':'second','version':1,'published_at':'2027-03-10T20:00:00Z',
                  'archived_at':None,'content':{**content,'title_es':'Feria de ciencias','body_es':'Los cursos presentan sus proyectos en el patio de la escuela.',
                  'title_en':'Science fair','body_en':'Students are showing their projects in the schoolyard.'}})
    drafts.append({'id':'draft','content':{**content,'title_es':'Reunión de familias','title_en':'Family meeting',
              'body_es':'Invitamos a las familias a conversar sobre los proyectos del trimestre.',
              'body_en':'Families are invited to discuss the projects for this term.'}})
    get('#news .open-staff').click()
    page.fill('[name=email]','admin@example.org')
    page.fill('[name=secret]','Admin local test')
    page.click('#staff [type=submit]')
    expect(get('.notebook')).to_be_visible()
    expect(get('.total[data-list=news] b')).to_have_text('2')
    fits()
    snap('home')
    for size in [320,390,600,768,851,1024,1101,1440]:
        page.set_viewport_size({'width':size,'height':740})
        fits()
    page.set_viewport_size({'width':width,'height':820})
    get('[data-block=news] .jump').first.click()
    expect(get('.proof')).to_contain_text('Bienvenidos')
    snap('preview')
    get('.back-link').click()
    get('[data-block=draft] .jump').last.click()
    expect(get('[name=title_es]')).to_have_value('Reunión de familias')
    fits()
    snap('editor')
    tab('account').click()
    get('.account-options button').click()
    expect(tab('content')).to_have_text('Content')
    tab('home').click()
    expect(get('[data-create=news]')).to_have_text('Story')
    fits()
    snap('home-en')
    tab('team').click()
    expect(get('.team-row')).to_have_count(3)
    expect(get('.team')).to_contain_text('Your role is protected')
    expect(get('.team')).to_contain_text('Invitation pending')
    fits()
    snap('team-en')
    get('.invite-start').click()
    expect(get('.invite-form')).to_contain_text('Review invitation')
    get('[name=inviteEmail]').fill('new@example.org')
    get('.invite-form [type=submit]').click()
    expect(get('.invite-review')).to_contain_text('Send invitation')
    page.keyboard.press('Escape')
    expect(get('[name=inviteEmail]')).to_have_value('new@example.org')
    assert not invitations
    tab('account').click()
    get('.account-options button').click()
    staff_error='PGRST202'
    tab('team').click()
    expect(get('.feedback')).to_contain_text('staff-roles.sql')
    staff_error=None
    get('.team').get_by_text('Actualizar').click()
    expect(get('.team-row')).to_have_count(3)
    expect(get('.team-row').first.locator('button')).to_have_count(0)
    expect(get('.team')).to_contain_text('Invitación pendiente')
    fits()
    snap('team')
    for size in [320,390,600,768,851,1024,1101,1440]:
        page.set_viewport_size({'width':size,'height':740})
        fits()
    page.set_viewport_size({'width':width,'height':820})
    get('.role-filter').last.click()
    expect(get('.team-row')).to_have_count(1)
    get('.role-filter').first.click()
    page.fill('.team input','DOCENCIA')
    expect(get('.team-row')).to_have_count(1)
    get('.role-action').click()
    expect(get('.role-sheet')).to_contain_text('docencia@example.org')
    fits()
    snap('choices')
    get('[data-role=editor].role-choice').click()
    expect(get('.role-sheet')).to_contain_text('Sin rol')
    get('.role-sheet').get_by_text('Cancelar').click()
    page.keyboard.press('Escape')
    expect(get('.team input')).to_have_value('DOCENCIA')
    assert not changes
    get('.role-action').click()
    get('[data-role=editor].role-choice').click()
    get('.role-sheet .primary').click()
    expect(get('.feedback')).to_contain_text('Personal · docencia')
    expect(get('.team-row').last).to_contain_text('Personal')
    assert changes==['editor']
    # Another administrator made a change while the confirmation was open.
    get('.role-action').first.click()
    get('[data-role=admin].role-choice').click()
    members[1]['assigned_role']=None
    get('.role-sheet .primary').click()
    expect(get('.feedback')).to_contain_text('cambiaron')
    assert changes==['editor']
    get('#staff').get_by_text('Actualizar',exact=True).click()
    for value,label in [('admin','Administración'),('editor','Personal'),('none','Sin rol')]:
        get('.role-action').first.click()
        get('.role-choice[data-role='+value+']').click()
        expect(get('.role-sheet')).to_contain_text('biblioteca@example.org')
        if value=='admin':
            snap('confirm-role')
        get('.role-sheet .primary').click()
        expect(get('.team-row').nth(1).locator('.role-badge')).to_have_text(label)
    assert changes==['editor','admin','editor',None]
    get('.invite-start').click()
    expect(get('[name=inviteRole][value=editor]')).to_be_checked()
    address=get('[name=inviteEmail]')
    address.fill('ADMIN@example.org')
    get('.invite-form [type=submit]').click()
    expect(get('.feedback')).to_contain_text('ya figura')
    assert not invitations
    address.fill('personal@example.org')
    get('[value=admin]').check()
    get('.invite-form [type=submit]').click()
    expect(get('.invite-review')).to_contain_text('Administración')
    get('.invite-review .secondary').click()
    assert not invitations
    get('[value=editor]').check()
    fits()
    snap('invite')
    get('.invite-form [type=submit]').click()
    expect(get('.invite-review')).to_contain_text('personal@example.org')
    snap('invite-confirm')
    get('.invite-review .primary').click()
    expect(get('.feedback')).to_contain_text('Invitación enviada')
    expect(get('.team-row').last).to_contain_text('Invitación pendiente')
    assert invitations==[{'email':'personal@example.org','role':'editor'}]
    invite_status='role_pending'
    get('.invite-start').click()
    address.fill('admin2@example.org')
    get('[value=admin]').check()
    get('.invite-form [type=submit]').click()
    get('.invite-review .primary').click()
    expect(get('.feedback')).to_contain_text('Revisá el rol')
    expect(get('.team-row').last).to_contain_text('Sin rol')
    assert invitations[-1]['role']=='admin'
    for invite_status,reason in [('limited','límite'),('smtp','SMTP'),('missing','invite-staff'),('unknown','confirmar el envío')]:
        get('.invite-start').click()
        address.fill('checking@example.org')
        get('.invite-form [type=submit]').click()
        get('.invite-review .primary').click()
        expect(get('.team-note')).to_contain_text(reason)
        get('.role-sheet').get_by_text('Volver a Equipo').click()
        expect(get('.team-row')).to_have_count(5)
    assert len(invitations)==6
    tab('content').click()
    get('[data-dest=news]').click()
    expect(get('.record')).to_have_count(2)
    snap('list')
    fits()
    page.fill('.desk-search input','CIÉNCIAS')
    expect(get('.record')).to_have_count(1)
    page.fill('.desk-search input','xyz')
    expect(get('.desk-empty')).to_contain_text('No hay coincidencias')
    page.fill('.desk-search input','')
    get('.record .remove').first.click()
    expect(get('.confirm-delete')).to_contain_text('Bienvenidos')
    snap('confirm')
    fits()
    get('.confirm-delete').get_by_text('Cancelar').click()
    assert not removed
    get('.record .remove').first.click()
    expect(get('.confirm-delete .secondary')).to_be_focused()
    page.keyboard.press('Escape')
    expect(get('.record')).to_have_count(2)
    assert not removed
    get('.record .remove').first.click()
    for delete_error,warning in [('PGRST202','delete-news.sql'),('23503','revisión pendiente'),('P0001','registro cambió')]:
        get('.confirm-delete .primary').click()
        expect(get('#staff .feedback')).to_contain_text(warning)
        assert not removed
    delete_error=None
    get('.confirm-delete').get_by_text('Cancelar').click()
    get('[data-news=draft]').click()
    expect(get('.record')).to_have_count(1)
    expect(get('.record')).to_contain_text('Reunión de familias')
    get('.record .remove').click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Borrador eliminado.')
    assert removed==['draft']
    get('[data-news=news]').click()
    get('.record .remove').first.click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Noticia eliminada.')
    assert removed==['draft','sample']
    expect(get('#news .feed')).not_to_contain_text('Bienvenidos')
    expect(get('#home .feed')).to_contain_text('Feria de ciencias')
    get('#staff').get_by_text('Retirar').click()
    expect(get('[data-news=archive]')).to_have_attribute('aria-current','page')
    get('.record .remove').click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Noticia eliminada.')
    assert removed==['draft','sample','second']
    expect(get('.record')).to_have_count(0)
    fits()
    # A real browser compresses the images and submits FormData to the mock bucket.
    get('[data-news=news]').click()
    get('.desk').get_by_text('Nueva noticia').click()
    page.fill('[name=title_es]','Taller de arte')
    page.fill('[name=body_es]','Ejemplo de galería y documento adjunto.')
    if width==360: get('.editor-languages').get_by_text('English').click()
    page.fill('[name=title_en]','Art workshop')
    page.fill('[name=body_en]','Example photo gallery and attached document.')
    if width==360: get('.editor-languages').get_by_text('Español').click()
    def sample(n):
        data=page.evaluate("""n=>{
          const c=document.createElement('canvas'); c.width=2000;c.height=1125;
          const g=c.getContext('2d');
          g.fillStyle=['#ffe8a5','#9bc7bb','#ffab8a'][n];
          g.fillRect(0,0,c.width,c.height);
          for(let i=0;i<8;i++) {
            g.save();g.translate(920,900);g.rotate((i-4)*0.26);
            g.fillStyle=['#9a2645','#15565a','#e46234','#6b315a','#408373','#ffb419','#a7384d','#483065'][i];
            g.fillRect(-74,-550,148,1800);g.fillStyle='#ffdda2';g.beginPath();
            g.moveTo(-74,-550);g.lineTo(0,-760);g.lineTo(74,-550);g.fill();
            g.fillStyle='#3c2015';g.beginPath();g.moveTo(-20,-704);g.lineTo(0,-760);g.lineTo(20,-704);g.fill();g.restore();
          }
          return c.toDataURL().split(',')[1];
        }""",n)
        return dict(name=f'test-{n}.png',mimeType='image/png',buffer=b64decode(data))
    photos=get('.media-edit input').first
    pdf=get('.media-edit input').last
    pdf.set_input_files(dict(name='falso.pdf',mimeType='application/pdf',buffer=b'not pdf'))
    expect(get('.file-status')).to_contain_text('válido')
    expect(photos).to_be_enabled()
    photos.set_input_files([sample(n) for n in range(3)])
    expect(get('.file-status')).to_have_text('Listo para guardar.',timeout=20000)
    expect(get('.file-row')).to_have_count(3)
    get('.file-remove').last.click()
    get('.file-row .text-link').click()
    pdf.set_input_files(dict(name='document.pdf',mimeType='application/pdf',buffer=b'%PDF-1.4\n%%EOF'))
    expect(get('.file-row')).to_have_count(3)
    get('.story-form').get_by_text('Vista previa').click()
    expect(get('.proof .photo-tile')).to_have_count(2)
    assert not drafts and page.evaluate('storeMock.size')==0
    get('.proof .photo-tile').first.click()
    page.keyboard.press('ArrowRight')
    expect(get('.photo-tools strong')).to_contain_text('2 de 2')
    page.keyboard.press('Escape')
    expect(get('.photo-view')).to_have_count(0)
    get('.back-link').click()
    page.evaluate('window.failUpload=true')
    get('.story-form').get_by_text('Guardar borrador').click()
    expect(get('#staff .feedback')).to_contain_text('news-media.sql')
    assert not drafts
    page.evaluate('window.failUpload=false')
    get('.story-form').get_by_text('Guardar borrador').click()
    expect(get('#staff .feedback')).to_have_text('Borrador guardado.')
    assert len(drafts[0]['content']['media'])==3 and page.evaluate('storeMock.size')==3
    get('.record-title').click()
    expect(get('.file-row img')).to_have_count(2)
    page.wait_for_function("Array.from(document.querySelectorAll('.file-row img')).every(x=>x.naturalWidth)")
    page.evaluate('''() => {
      downloads.length=0;
      window.pausePhotos=new Promise(done=>{window.resumePhotos=done});
    }''')
    get('.story-form [type=submit]').click()
    expect(get('#staff .feedback')).to_have_text('Noticia publicada.')
    assert page.evaluate('storeMock.size')==3
    get('#staff .exit').click()
    expect(get('#news .photo-tile')).to_have_count(2)
    # Opening the same cover while it is in flight shares one Storage request.
    page.wait_for_function('downloads.length>0')
    get('#news .read').click()
    get('.reader-page .photo-tile').first.click()
    page.evaluate('resumePhotos()')
    page.wait_for_function("document.querySelector('.photo-frame img')?.naturalWidth===1600")
    get('.photo-close').click()
    page.wait_for_function('history.state?.photoIndex==null')
    get('.reader-back').click()
    expect(get('.story-reader')).to_be_hidden()
    page.wait_for_function("document.querySelector('#news img')?.naturalWidth===1600")
    snap('gallery')
    get('#news .photo-tile').first.click()
    get('.photo-pager button').last.click()
    expect(get('.photo-tools strong')).to_contain_text('2 de 2')
    get('.photo-close').click()
    get('#news .read').click()
    expect(get('#reader-title')).to_have_text('Taller de arte')
    assert page.url.endswith('#story-sample')
    assert get('.story-reader').evaluate('r=>r.clientHeight===innerHeight && r.scrollWidth===r.clientWidth')
    snap('reader')
    get('.reader-page .photo-tile').last.click()
    expect(get('.photo-tools strong')).to_contain_text('2 de 2')
    page.go_back()
    expect(get('.photo-view')).to_have_count(0)
    expect(get('.story-reader')).to_be_visible()
    get('.reader-bar .lang').click()
    expect(get('#reader-title')).to_have_text('Art workshop')
    with page.expect_download() as doc:
        get('.reader-page .story-documents button').click()
    assert doc.value.path().read_bytes().startswith(b'%PDF-')
    get('.reader-back').click()
    expect(get('.story-reader')).to_be_hidden()
    expect(get('#news .story-documents')).to_contain_text('Document 1')
    with page.expect_download() as dl:
        get('#news .story-documents button').click()
    assert dl.value.suggested_filename.endswith('.pdf') and dl.value.path().read_bytes().startswith(b'%PDF-')
    page.click('#langBtn')
    page.wait_for_function("document.querySelector('#news img')?.naturalWidth===1600")
    cover,other,pdf_path=posts[0]['content']['media']
    assert sorted(page.evaluate('downloads'))==sorted([cover,other,pdf_path,pdf_path])
    get('.top-entry').click()
    expect(get('.notebook')).to_be_visible()
    admin=False
    tab('team').click()
    expect(tab('team')).to_have_count(0)
    expect(get('.invite-start')).to_have_count(0)
    expect(get('.notebook')).to_be_visible()
    revoked=True
    page.evaluate('key=>{window.failRead=key}',cover)
    tab('draft').click()
    expect(get('#staffTitle')).to_have_text('Ingreso del personal')
    expect(get('.feedback')).to_contain_text('Ya no tenés acceso')
    # Session revocation clears public images. A failed download must not stick.
    get('#staff .exit').click()
    expect(get('#news .photo-tile').first).to_contain_text('Foto no disponible')
    page.click('#langBtn')
    page.wait_for_function("document.querySelector('#news img')?.naturalWidth===1600")
    assert page.evaluate('downloads').count(cover)==3
    assert not errors, errors
    print('PASS',width,'setup, invitation link, project and email checks, invite code, password, draft, publish, text, workspace, language, preview, unsaved changes, archive/restore, search, deletion, role management, staff invitations, mail errors, session revocation, compressed photos, shared downloads, retry, cache reset, gallery, fullscreen reader and PDF')
    page.close()

with TemporaryDirectory() as temp, sync_playwright() as pw:
    folder=Path(temp)
    (folder/'setup.html').write_bytes((Path(__file__).resolve().parents[1]/'portal/dist/setup.html').read_bytes())
    firefox=pw.firefox.launch()
    check(firefox,folder.as_uri()+'/',360)
    firefox.close()
    handler=partial(SimpleHTTPRequestHandler,directory=temp)
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        chromium=pw.chromium.launch(executable_path=which('chromium'))
        check(chromium,f'http://127.0.0.1:{server.server_port}/',1280)
        chromium.close()
        server.shutdown()
