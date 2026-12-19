"""Browser tests for the portable generator and client. No real Auth or project."""
from functools import partial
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
    page.on('dialog',lambda d:d.accept())
    get = page.locator
    posts = []
    drafts = []
    admin = False
    verified = []
    removed = []
    delete_error = None
    def snap(name):
        if getenv('PANEL_SCREENSHOTS'):
            page.wait_for_timeout(400)
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'panel-{width}-{name}.png'))
    token = 'mock-invitation-' + 'a'*32
    link = 'https://'+'x'*20+'.supabase.co/auth/v1/verify?token='+token+'&type=invite&redirect_to=https%3A%2F%2Fexample.org'

    def respond(url, method, data):
        path = urlparse(url).path
        response = []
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
        elif path.endswith('/my_staff_role'):
            response = 'admin' if admin else 'editor'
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
    page.add_init_script('''window.fetch = async (input, init) => {
      const request = new Request(input,init);
      if (new URL(request.url).hostname !== 'x'.repeat(20) + '.supabase.co') throw new Error('Unexpected URL');
      const body = await request.text();
      const data = await window.mockApi(request.url,request.method,body ? JSON.parse(body) : {});
      return Response.json(data,{status:data?.code ? 400 : 200});
    }''')
    page.route('https://**',lambda r:r.abort())
    page.goto(origin+'setup.html')
    page.fill('#url','https://'+'x'*20+'.supabase.co')
    page.fill('#key','sb_secret_invalid')
    page.click('button')
    assert 'sb_publishable_' in get('#result').inner_text()
    page.fill('#key','sb_publishable_'+'x'*25)
    with page.expect_download() as dl:
        page.click('button')
    assert dl.value.suggested_filename=='index.html'
    dl.value.save_as(folder/'index.html')
    page.reload()
    page.set_input_files('#previous',folder/'index.html')
    expect(get('#url')).to_have_value('https://'+'x'*20+'.supabase.co')
    expect(get('#key')).to_have_value('sb_publishable_'+'x'*25)
    page.goto(origin+'index.html#news')
    expect(get('#news .feed')).to_contain_text('Todavía')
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
    page.fill('[name=password]','Example local test')
    page.fill('[name=repeat]','Example local test')
    page.click('#staff [type=submit]')
    expect(get('#staffTitle')).to_have_text('Redacción')
    get('#staff').get_by_text('Nueva noticia').click()
    for key,value in [('title_es','Título de prueba'),('title_en','Test title'),('body_es','<img src=x>'),('body_en','Text')]:
        page.fill(f'[name={key}]',value)
    get('#staff').get_by_text('Guardar borrador').click()
    expect(get('#staff .remove')).to_have_count(0)
    get('#staff').get_by_text('Título de prueba').click()
    page.click('#staff [type=submit]')
    expect(get('#staff .feedback')).to_have_text('Noticia publicada.')
    assert get('#staff').get_by_text('Retirar').count()==0
    expect(get('#news .feed')).to_contain_text('<img src=x>')
    assert get('#news .feed img').count()==0
    get('#staff').get_by_text('Cerrar sesión').click()
    expect(get('#staffTitle')).to_have_text('Ingreso del personal')
    page.click('#staff .exit')
    page.click('#langBtn')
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
    page.click('#staff [type=submit]')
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
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#staff').scrollWidth<=document.querySelector('#staff').clientWidth")
    fits()
    content={'title_es':'¡Bienvenidos a School 2.0!','title_en':'Welcome to School 2.0!',
             'body_es':'Estamos probando el nuevo portal escolar del IPEM 187. Pronto podrás consultar noticias y horarios.',
             'body_en':'We are testing the school portal.'}
    get('#staff .exit').click()
    posts[0]['content']=content.copy()
    page.reload()
    expect(get('#news .feed')).to_contain_text('Welcome')
    page.click('#langBtn')
    posts.append({'id':'second','version':1,'published_at':'2027-03-10T20:00:00Z',
                  'archived_at':None,'content':{**content,'title_es':'Feria de ciencias','body_es':'Los cursos presentan sus proyectos en el patio de la escuela.'}})
    drafts.append({'id':'draft','content':{**content,'title_es':'Reunión de familias'}})
    get('#news .open-staff').click()
    page.fill('[name=email]','admin@example.org')
    page.fill('[name=secret]','Admin local test')
    page.click('#staff [type=submit]')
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
    get('[data-section=draft]').click()
    get('.record .remove').click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Borrador eliminado.')
    assert removed==['draft']
    get('[data-section=news]').click()
    get('.record .remove').first.click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Noticia eliminada.')
    assert removed==['draft','sample']
    expect(get('#news .feed')).not_to_contain_text('Bienvenidos')
    expect(get('#home .feed')).to_contain_text('Feria de ciencias')
    get('#staff').get_by_text('Retirar').click()
    expect(get('[data-section=archive]')).to_have_attribute('aria-pressed','true')
    get('.record .remove').click()
    get('.confirm-delete .primary').click()
    expect(get('#staff .feedback')).to_have_text('Noticia eliminada.')
    assert removed==['draft','sample','second']
    expect(get('.record')).to_have_count(0)
    fits()
    assert not errors, errors
    print('PASS',width,'setup, invitation link, project and email checks, invite code, password, draft, publish, text, admin archive/restore, search, cancel and deletion')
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
