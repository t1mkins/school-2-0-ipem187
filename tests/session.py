"""Restart a browser with the same profile, but never contact a real Auth server."""
from pwa_assets import fixture
from base64 import b64decode
from pathlib import Path
from json import dumps
from re import search
from shutil import which
from tempfile import TemporaryDirectory
from os import getenv
from playwright.sync_api import expect, sync_playwright

root=Path(__file__).resolve().parents[1]
template=search("const template = '([^']+)'",(root/'portal/dist'/('setup-pwa.html' if getenv('PWA_TEST') else 'setup.html')).read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url='https://portal.example.org/'
session_key='ipem187-'+'x'*20+'.supabase.co-auth-v1'
mock="""window.calls=[];
window.fetch=async(input,init)=>{
  const req=new Request(input,init);
  const u=new URL(req.url);
  const user={id:'fixture',email:'staff@example.org'};
  const path=u.pathname.split('/').pop();
  calls.push(path);
  switch(path){
    case 'publications': case 'submissions': return Response.json([]);
    case 'get_school_pages': return Response.json({about:null,contact:null});
    case 'get_school_notices': return Response.json({items:[],seconds:3600});
    case 'get_school_planner': return Response.json({calendar:null,schedule:null});
    case 'token':
      if(u.searchParams.get('grant_type')==='refresh_token'){
        calls.push('refresh');
        if(window.expired) return Response.json({message:'Invalid session',code:'refresh_token_not_found'},{status:400});
      }
      return Response.json({user,access_token:'test-access',refresh_token:'test-refresh',token_type:'bearer',expires_in:3600});
    case 'user':
      if(window.invalidUser) return Response.json({message:'No user'},{status:401});
      return Response.json(user);
    case 'my_school_profile':return Response.json({revision:0});
    case 'my_staff_role':
      if(req.headers.get('authorization')!=='Bearer test-access') return Response.json(null);
      if(window.failRole) return Response.json({message:'Offline'},{status:503});
      return Response.json(window.staffRole);
    case 'logout': return Response.json({});
    default: throw Error('Unexpected request');
  }
};"""

def check(engine,options,width):
    errors=[]
    with TemporaryDirectory() as profile:
        def launch():
            ctx=engine.launch_persistent_context(profile,**options,viewport={'width':width,'height':820},service_workers='block')
            ctx.set_default_timeout(6000)
            ctx.route('**/*',lambda r:fixture(r,url,html))
            ctx.add_init_script(mock)
            return ctx
        def visit(role='editor',extra=''):
            page=ctx.new_page()
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.add_init_script("window.staffRole="+dumps(role)+";"+extra)
            page.goto(url)
            return page
        def login(page,remember=True):
            page.click('.top-entry')
            expect(page.locator('#staffTitle')).to_have_text('Ingreso del personal')
            toggle=page.locator('[name=remember]')
            expect(toggle).to_be_visible()
            expect(page.locator('.panel-version')).to_have_text('Panel 1.98.3.2'+(' · PWA' if getenv('PWA_TEST') else ''))
            if toggle.is_enabled():
                expect(toggle).to_be_checked()
                if not remember: toggle.uncheck()
            else:
                assert not remember
                expect(toggle).not_to_be_checked()
                expect(page.locator('.remember-device')).to_contain_text('bloquea')
            if getenv('PANEL_SCREENSHOTS') and remember:
                page.wait_for_timeout(400)
                page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'session-{width}.png'))
            page.fill('[name=email]','staff@example.org')
            page.fill('[name=secret]','Example temporary password')
            page.click('#staff [type=submit]')
            expect(page.locator('.notebook')).to_be_visible()
            if remember:
                assert not page.evaluate("JSON.stringify(localStorage).includes('Example temporary password')")
        def saved(page):
            return page.evaluate('k=>!!localStorage.getItem(k)',session_key)
        def restored(page,label='Redacción'):
            expect(page.locator('.top-entry')).to_have_attribute('aria-label','Abrir mi panel · '+label)
            assert not page.locator('#staff').is_visible()
            assert page.evaluate("calls.includes('user') && calls.includes('my_staff_role') && !calls.includes('submissions')")
        def expire(page):
            page.evaluate('''k=>{const s=JSON.parse(localStorage.getItem(k));s.expires_at=1;
              localStorage.setItem(k,JSON.stringify(s))}''',session_key)
        ctx=launch()
        p=visit('admin')
        login(p)
        assert saved(p)
        p.click('[data-section=account]')
        switch=p.locator('.session-switch')
        expect(switch).to_have_attribute('aria-checked','true')
        if getenv('PANEL_SCREENSHOTS'):
            p.wait_for_timeout(350)
            p.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'account-{width}.png'))
        switch.click()
        expect(switch).to_have_attribute('aria-checked','false')
        assert not saved(p)
        p.click('[data-section=home]')
        expect(p.locator('.create-notice')).to_be_visible()
        p.reload()
        login(p,False)
        p.click('[data-section=account]')
        expect(switch).to_have_attribute('aria-checked','false')
        switch.click()
        expect(switch).to_have_attribute('aria-checked','true')
        assert saved(p)
        ctx.close()
        ctx=launch()
        p=visit('editor')
        restored(p)
        assert not p.evaluate("calls.includes('token')")
        p.click('.top-entry')
        expect(p.locator('#staffTitle')).to_have_text('Redacción')
        expect(p.locator('[data-section=team]')).to_have_count(0)
        expect(p.locator('[data-section=about],[data-section=contact],[data-school],[data-section=avisos],.create-notice')).to_have_count(0)
        p.click('[data-section=account]')
        expect(p.locator('.session-note')).to_contain_text('guardada')
        other=visit('editor')
        restored(other)
        other.click('.top-entry')
        expect(other.locator('.notebook')).to_be_visible()
        p.locator('#staff').get_by_text('Cerrar sesión').click()
        expect(other.locator('#staffTitle')).to_have_text('Ingreso del personal')
        assert not saved(p)
        other.close()
        p.reload()
        login(p,False)
        assert not saved(p)
        # Shared computer: restart the same profile with persistence disabled.
        ctx.close()
        ctx=launch()
        p=visit()
        expect(p.locator('.top-entry')).to_have_attribute('aria-label','Iniciar sesión · Personal de IPEM 187')
        assert not saved(p)
        assert p.evaluate("!calls.includes('user') && !calls.includes('my_staff_role') && !calls.includes('submissions')")
        login(p)
        expire(p)
        p.reload()
        restored(p)
        assert p.evaluate("calls.includes('refresh')")
        p.close()
        p=visit('editor','window.failRole=true')
        p.click('.top-entry')
        expect(p.locator('#staff')).to_contain_text('Reintentar')
        assert saved(p)
        p.evaluate('window.failRole=false')
        p.locator('#staff').get_by_text('Reintentar').click()
        expect(p.locator('.notebook')).to_be_visible()
        p.close()
        p=visit(None)
        p.wait_for_function('k=>!localStorage.getItem(k)',arg=session_key)
        expect(p.locator('.top-entry')).to_have_attribute('aria-label','Iniciar sesión · Personal de IPEM 187')
        assert not p.evaluate("calls.includes('submissions')")
        p.close()
        p=visit('admin')
        login(p)
        expire(p)
        p.close()
        p=visit('admin','window.expired=true')
        p.wait_for_function('k=>!localStorage.getItem(k)',arg=session_key)
        assert not p.evaluate("calls.includes('submissions')")
        p.close()
        p=visit('admin')
        login(p)
        p.close()
        p=visit('admin','window.invalidUser=true')
        p.wait_for_function('k=>!localStorage.getItem(k)',arg=session_key)
        assert not p.evaluate("calls.includes('my_staff_role')")
        p.close()
        p=visit('admin','Object.defineProperty(window,"localStorage",{get(){throw new Error("blocked")}})')
        login(p,False)
        p.click('[data-section=account]')
        expect(p.locator('.session-switch')).to_be_disabled()
        expect(p.locator('.session-note')).to_contain_text('bloquea')
        p.close()
        ctx.close()
        assert not errors,errors
        print('PASS',width,'browser restart, role change, logout across tabs, shared device, refresh, retry, revoked role, expired session, blocked storage')

with sync_playwright() as pw:
    check(pw.chromium,dict(executable_path=which('chromium'),args=['--disable-background-networking']),360)
    check(pw.firefox,{},1280)
