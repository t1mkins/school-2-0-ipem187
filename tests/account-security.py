"""Test real Supabase JS requests on a routed HTTPS page with a fake Auth backend."""
from pwa_assets import fixture, wait_until
from base64 import b64decode
from os import getenv
from pathlib import Path
from re import search
from shutil import which
from playwright.sync_api import expect,sync_playwright

root=Path(__file__).resolve().parents[1]
template=search("const template = '([^']+)'",(root/'portal/dist'/('setup-pwa.html' if getenv('PWA_TEST') else 'setup.html')).read_text())[1]
html=b64decode(template).decode().replace('IPEM_PROJECT_URL','https://'+'x'*20+'.supabase.co').replace('IPEM_PUBLIC_KEY','sb_publishable_'+'x'*25)
url='https://portal.example.org/escuela/'
code='test-code-for-recovery-only'
mock="""window.audit={exchanges:0,updates:0,requests:0,logout:[],privateReads:0};
window.fetch=async(input,init)=>{
  const req=new Request(input,init),u=new URL(req.url);
  const path=u.pathname.split('/').pop();
  const user={id:'test-user',email:'staff@example.org'};
  const token=req.headers.get('authorization');
  const body=req.method==='GET'?{}:JSON.parse((await req.text())||'{}');
  const ok=data=>Response.json(data);
  const fail=(code,status=400)=>Response.json({code,message:'Test error'},{status,headers:{'X-Supabase-Api-Version':'2024-01-01'}});
  switch(path){
    case 'publications':return ok([]);
    case 'submissions':audit.privateReads++;return ok([]);
    case 'get_school_notices':return ok({items:[],seconds:3600});
    case 'get_school_planner':case 'get_school_pages':return ok({});
    case 'recover':
      audit.requests++;
      audit.redirect=u.searchParams.get('redirect_to');
      audit.challenge=body.code_challenge_method==='s256' && !!body.code_challenge;
      if(window.limited)return fail('over_email_send_rate_limit',429);
      if(window.unknown)return fail('user_not_found');
      return ok({});
    case 'token':{
      const recovery=u.searchParams.get('grant_type')==='pkce';
      if(recovery){
        audit.exchanges++;
        if(window.codeExpired || !body.code_verifier || body.auth_code!=='test-code-for-recovery-only')return fail('flow_state_expired');
      } else if(body.password==='wrong') return fail('invalid_credentials');
      const mode=recovery?'temporary-reset':body.password==='Current test password'?'verified':'main';
      return ok({access_token:mode+'-access',refresh_token:mode+'-refresh',expires_in:3600,token_type:'bearer',user});
    }
    case 'my_school_profile':return Response.json({revision:0});
    case 'my_staff_role':return ok(window.revoked?null:'admin');
    case 'user':
      if(req.method==='PUT'){
        audit.updates++;
        audit.authorized=token==='Bearer temporary-reset-access' ||
          (token==='Bearer verified-access' && body.current_password==='Current test password');
        if(!audit.authorized)return fail('bad_credentials',401);
      }
      return ok(user);
    case 'logout':
      audit.logout.push(u.searchParams.get('scope'));
      return ok({});
  }
  throw Error('Unexpected call');
};"""

def check(engine,options,width):
    browser=engine.launch(**options)
    errors=[]
    def profile():
        context=browser.new_context(viewport={'width':width,'height':820},reduced_motion='reduce')
        context.set_default_timeout(6000)
        context.route('**/*',lambda r:fixture(r,url if r.request.url.startswith('https:') else 'http://portal.example.org/',html))
        context.add_init_script(mock)
        return context
    ctx=profile()
    def visit(route=url,init='',context=ctx):
        p=context.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        if init:p.add_init_script(init)
        p.goto(route)
        return p
    def snap(page,name):
        if getenv('PANEL_SCREENSHOTS'):
            page.screenshot(path=str(Path(getenv('PANEL_SCREENSHOTS'))/f'auth-{width}-{name}.png'))
        assert page.evaluate("""[document.documentElement,...document.querySelectorAll('#staff,.staff-scroll,.staff-paper,.secret-field')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
    def send(page):
        page.click('.top-entry')
        page.fill('[name=email]','staff@example.org')
        page.click('.forgot-password')
        expect(page.locator('[name=email]')).to_have_value('staff@example.org')
        page.click('#staff [type=submit]')
    p=visit(url+'?v=1.6.1#news')
    send(p)
    expect(p.locator('#staffTitle')).to_have_text('Revisá tu correo')
    assert p.evaluate('audit.challenge && audit.requests===1') and p.evaluate('audit.redirect')==url
    snap(p,'sent')
    callback=url+'?code='+code
    # A different browser profile has no verifier. The original request
    # must still work in the browser that requested the recovery email.
    other=profile()
    wrong_browser=visit(callback,context=other)
    expect(wrong_browser.locator('#staff')).to_contain_text('Pedí uno nuevo')
    assert wrong_browser.url==url
    assert wrong_browser.evaluate('audit.updates===0 && audit.exchanges===0 && audit.privateReads===0')
    other.close()
    reset=visit(callback)
    expect(reset.locator('[name=password]')).to_be_visible()
    snap(reset,'reset')
    assert reset.url==url
    assert reset.evaluate("audit.privateReads===0 && audit.exchanges===1 && !JSON.stringify(localStorage).includes('temporary-reset')")
    for name in ('password','repeat'):
        reset.fill('[name='+name+']','Short test')
    reset.click('#staff [type=submit]')
    expect(reset.locator('.password-quality')).to_have_attribute('data-level','1')
    assert reset.evaluate('audit.updates===0')
    reset.fill('[name=password]','aaaaaaaaaaaa')
    reset.fill('[name=repeat]','aaaaaaaaaaaa')
    reset.click('#staff [type=submit]')
    expect(reset.locator('.password-quality')).to_have_attribute('data-level','1')
    reset.fill('[name=password]','New test password phrase')
    reset.click('#staff [type=submit]')
    expect(reset.locator('#staff .feedback')).to_contain_text('no coinciden')
    assert reset.evaluate('audit.updates')==0
    reset.fill('[name=repeat]','New test password phrase')
    reset.click('#staff [type=submit]')
    expect(reset.locator('[name=secret]')).to_be_visible()
    assert reset.evaluate("audit.authorized && audit.updates===1 && audit.logout.includes('local') && !JSON.stringify(localStorage).includes('password phrase')")
    reset.close()
    for bad in [callback,url+'#error=access_denied&error_code=otp_expired',url+'#access_token=bogus&refresh_token=test&type=recovery']:
        invalid=visit(bad)
        expect(invalid.locator('#staff')).to_contain_text('Pedí uno nuevo')
        assert invalid.url==url
        assert invalid.evaluate('audit.updates===0 && audit.exchanges===0')
        invalid.close()
    p.reload()
    send(p)
    expect(p.locator('.return-login')).to_be_visible()
    expired=visit(callback,'window.codeExpired=true')
    expect(expired.locator('#staff')).to_contain_text('Pedí uno nuevo')
    assert expired.url==url
    assert expired.evaluate('audit.exchanges===1 && audit.updates===0 && audit.privateReads===0')
    expired.close()
    p.reload()
    send(p)
    expect(p.locator('.return-login')).to_be_visible()
    cancelled=visit(callback)
    expect(cancelled.locator('[name=password]')).to_be_visible()
    cancelled.click('#staff .exit')
    wait_until(cancelled,"audit.logout.includes('local')")
    assert cancelled.evaluate("audit.updates===0 && !JSON.stringify(localStorage).includes('temporary-reset')")
    cancelled.click('.top-entry')
    expect(cancelled.locator('[name=secret]')).to_be_visible()
    cancelled.close()
    p.reload()
    send(p)
    expect(p.locator('.return-login')).to_be_visible()
    denied=visit(callback,'window.revoked=true')
    expect(denied.locator('#staff')).to_contain_text('acceso del personal')
    assert denied.evaluate("audit.logout.includes('local') && !audit.updates")
    denied.close()
    p.reload()
    p.evaluate('window.limited=true')
    send(p)
    expect(p.locator('.feedback')).to_contain_text('Esperá')
    p.evaluate('window.limited=false;window.unknown=true')
    p.click('#staff [type=submit]')
    expect(p.locator('#staffTitle')).to_have_text('Revisá tu correo')
    p.close()
    insecure=visit('http://portal.example.org/')
    insecure.click('.top-entry')
    insecure.click('.forgot-password')
    expect(insecure.locator('#staff')).to_contain_text('HTTPS')
    assert insecure.evaluate('audit.requests===0')
    insecure.close()
    p=visit()
    p.click('.top-entry')
    snap(p,'login')
    p.click('.secret-toggle')
    expect(p.locator('[name=secret]')).to_have_attribute('type','text')
    p.click('.secret-toggle')
    expect(p.locator('[name=secret]')).to_have_attribute('type','password')
    p.fill('[name=email]','staff@example.org')
    p.fill('[name=secret]','Example sign in')
    p.click('#staff [type=submit]')
    p.click('[data-section=account]')
    snap(p,'account')
    p.click('.reset-address summary')
    expect(p.locator('.reset-address input')).to_have_value(url)
    p.click('.reset-address summary')
    p.once('dialog',lambda d:d.dismiss())
    p.click('.other-sessions')
    assert p.evaluate('audit.logout.length')==0
    p.once('dialog',lambda d:d.accept())
    p.click('.other-sessions')
    expect(p.locator('.feedback')).to_contain_text('renovación')
    assert p.evaluate('audit.logout')==['others']
    expect(p.locator('.session-switch')).to_have_attribute('aria-checked','true')
    expect(p.locator('.account-options button')).to_have_count(0)
    p.click('.change-link')
    for name in ('current','password','repeat'):
        p.fill('[name='+name+']','Current test password')
    p.click('#staff [type=submit]')
    expect(p.locator('.feedback')).to_contain_text('distinta de la actual')
    assert p.evaluate('audit.updates===0')
    p.fill('[name=current]','wrong')
    p.fill('[name=password]','New test password phrase')
    p.fill('[name=repeat]','New test password phrase')
    snap(p,'change')
    p.click('#staff [type=submit]')
    expect(p.locator('.feedback')).to_contain_text('contraseña actual')
    assert p.evaluate('audit.updates')==0
    p.fill('[name=current]','Current test password')
    p.click('#staff [type=submit]')
    expect(p.locator('.feedback')).to_contain_text('Contraseña actualizada')
    assert p.evaluate('audit.updates===1 && audit.authorized')
    expect(p.locator('.forgot-password')).to_have_text('¿Olvidaste tu contraseña?')
    p.reload()
    p.click('.top-entry')
    expect(p.locator('[name=secret]')).to_be_visible()
    assert p.evaluate("!JSON.stringify(localStorage).includes('Current test password') && !JSON.stringify(localStorage).includes('New test password phrase')")
    assert not errors,errors
    browser.close()
    print('PASS',width,'recovery, isolated session, other profile, cancellation, invalid, expired and reused links, revoked role, rate limit, privacy, strength, password change, other sessions, Spanish')

with sync_playwright() as pw:
    check(pw.chromium,dict(executable_path=which('chromium')),360)
    check(pw.firefox,{},1280)
