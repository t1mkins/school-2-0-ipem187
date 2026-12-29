"""Employee news workflow on the PWA template with local mock sessions and stories."""
from pwa_assets import fixture
from base64 import b64decode
from os import getenv
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
template=search("const template = '([^']+)'",(root/'portal/dist/setup-pwa.html').read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url='https://news.example.org/'
mock="""const story={title_es:'Feria de ciencias',body_es:'Los cursos presentan sus proyectos.',title_en:'Science fair',body_en:'Students present their projects.'};
window.drafts=[{id:'a',content:{...story,title_es:'Salida al museo',body_es:''}},
              {id:'b',content:{...story,title_es:'Encuentro de familias',title_en:'Family meeting'}}];
window.posts=[{id:'n',content:story,published_at:'2026-03-09T14:00:00Z',version:1}];
window.writes=[];
window.fetch=async(input,init)=>{
  const req=new Request(input,init);
  const url=new URL(req.url);
  const path=url.pathname.split('/').pop();
  switch(path){
    case 'publications':return Response.json(posts);
    case 'get_school_pages':return Response.json({about:null,contact:null});
    case 'get_school_notices':return Response.json({items:[],seconds:3600});
    case 'get_school_planner':return Response.json({calendar:null,schedule:null});
    case 'token':return Response.json({user:{id:'t',email:'staff@example.org'},access_token:'test-access',refresh_token:'test-refresh',token_type:'bearer',expires_in:3600});
    case 'my_school_profile':return Response.json({revision:0});
    case 'my_staff_role':return Response.json('editor');
    case 'submissions':{
      if(req.method==='GET')return Response.json(drafts);
      if (window.failSave) return Response.json({code:'error'},{status:400});
      const data=await req.json();
      if(req.method==='POST')drafts.push({...data,id:'new'});
      const id=req.method==='POST'?'new':url.searchParams.get('id').slice(3);
      const row=drafts.find(d=>d.id===id);
      row.content=data.content;
      writes.push(req.method+' '+id);
      return Response.json({id});
    }
    case 'publish_news':{
      const {draft_id}=await req.json();
      const row=drafts.splice(drafts.findIndex(d=>d.id===draft_id),1)[0];
      posts.push({...row,version:1,published_at:'2026-03-10T14:00:00Z'});
      return Response.json('published');
    }
    default:throw Error('Unexpected request');
  }
}"""

def check(engine,width):
    browser=engine.launch(executable_path=which('chromium') if engine.name=='chromium' else None)
    page=browser.new_page(viewport={'width':width,'height':820},service_workers='block',reduced_motion='reduce')
    page.route('**/*',lambda r:fixture(r,url,html))
    page.add_init_script(mock)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.set_default_timeout(8000)
    get=page.locator
    def snap(name):
        assert page.evaluate("""[...document.querySelectorAll('#staff,.staff-scroll,.staff-paper,.story-form,.draft-filters,.editor-home')].every(el=>el.scrollWidth<=el.clientWidth+1)"""),name
        if getenv('PANEL_SCREENSHOTS'):
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'desk-{width}-{name}.png'))
    requests=[]
    page.on('request',lambda r:requests.append(r.url))
    page.goto(url)
    assert not any('/staff-' in path or '/editors-' in path for path in requests)
    page.click('.top-entry')
    page.fill('[name=email]','staff@example.org')
    assert any('/staff-' in path for path in requests)
    assert not any('/editors-' in path for path in requests)
    page.fill('[name=secret]','test password')
    page.click('#staff [type=submit]')
    expect(get('.draft-stack .jump')).to_have_count(2)
    expect(get('#staff [data-section=team],#staff [data-section=faq],#staff .create-notice,#staff .remove')).to_have_count(0)
    assert any('/editors-' in path for path in requests)
    snap('home')
    page.click('.panel-find')
    expect(get('.rail-menu [data-section=academic],.rail-menu [data-section=content]')).to_have_count(0)
    page.fill('.panel-hub input','Family meeting')
    expect(get('.panel-results .jump')).to_have_count(0)
    page.fill('.panel-hub input','Encuentro')
    expect(get('.panel-results .jump')).to_have_count(1)
    page.click('[data-section=home]')
    for size in (320,390,768,1024,1101):
        page.set_viewport_size({'width':size,'height':780})
        assert page.evaluate("document.querySelector('.staff-scroll').scrollWidth<=document.querySelector('.staff-scroll').clientWidth+1")
    page.set_viewport_size({'width':width,'height':820})
    page.click('[data-filter=ready]')
    expect(get('.draft-stack .jump')).to_have_count(1)
    expect(get('.draft-stack')).to_contain_text('Encuentro')
    page.click('[data-filter=writing]')
    page.click('.draft-stack .jump')
    expect(get('[name=title_en],[name=body_en],.editor-languages')).to_have_count(0)
    expect(get('.story-readiness')).to_contain_text('Falta el texto')
    snap('resume')
    page.fill('[name=title_es]','Visita al museo')
    page.fill('[name=body_es]','   ')
    page.click('.story-form [type=submit]')
    assert page.evaluate('writes.length')==0
    page.fill('[name=body_es]','Visita escolar.')
    page.evaluate('window.failSave=true')
    page.click('.save-here')
    expect(get('#staff .feedback')).to_contain_text('conexión')
    expect(get('.save-state')).to_have_text('Sin guardar')
    expect(get('[name=title_es]')).to_have_value('Visita al museo')
    page.evaluate('window.failSave=false')
    page.click('.save-here')
    expect(get('.save-state')).to_contain_text('Guardado')
    expect(get('.story-readiness')).to_contain_text('Listo para publicar')
    snap('saved')
    page.click('[data-section=draft]')
    page.click('[data-filter=ready]')
    page.fill('#staff input[type=search]','no such text')
    get('.desk-empty button').click()
    expect(get('.record')).to_have_count(2)
    get('.desk').get_by_text('Nueva noticia').click()
    page.click('.save-here')
    expect(get('#staff .feedback')).to_contain_text('Agregá')
    page.fill('[name=title_es]','Día del libro')
    page.press('[name=title_es]','Control+s')
    expect(get('.save-state')).to_contain_text('Guardado')
    expect(get('[name=title_es]')).to_be_focused()
    page.fill('[name=body_es]','Lecturas en el patio.')
    page.click('.save-here')
    expect(get('.save-state')).to_contain_text('Guardado')
    assert page.evaluate('writes')==['PATCH a','POST new','PATCH new']
    page.click('[data-section=home]')
    expect(get('.draft-stack .jump')).to_have_count(3)
    expect(get('.draft-stack .jump').first).to_contain_text('Día del libro')
    page.click('#staff .exit')
    assert page.evaluate("drafts[0].content.title_en==='Science fair' && drafts[0].content.body_en==='Students present their projects.'")
    assert page.evaluate("drafts[2].content.body_en===drafts[2].content.body_es")
    page.click('.top-entry')
    expect(get('.draft-stack')).to_contain_text('Listo para publicar')
    page.click('[data-filter=ready]')
    get('.draft-stack .jump').filter(has_text='Día del libro').click()
    page.click('.story-form [type=submit]')
    expect(get('#staff .feedback')).to_have_text('Noticia publicada.')
    assert page.evaluate('posts.length===2 && drafts.length===2')
    assert not page.evaluate("JSON.stringify(localStorage).includes('Visita al museo')")
    assert not errors,errors
    print('PASS',engine.name,width,'employee queue, filters, saved translation, validation, error, quick save, shortcut, one draft, Spanish-only publish')
    browser.close()

with sync_playwright() as pw:
    check(pw.chromium,360)
    check(pw.firefox,1280)
