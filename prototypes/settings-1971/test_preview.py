"""Exercise only the compiled local file, with external requests blocked."""
from pathlib import Path
from shutil import which
import os
import sys
from playwright.sync_api import sync_playwright, expect

source=Path(sys.argv[1]).resolve()
shots=Path(os.getenv('SHOTS','/tmp/preview1971'))
shots.mkdir(exist_ok=True,parents=True)

def check(browser,width,local=False,reduced=False):
    p=browser.new_page(viewport=dict(width=width,height=844 if width<600 else 920),
        reduced_motion='reduce' if reduced else 'no-preference')
    p.set_default_timeout(4200)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    url=source.as_uri() if local else 'https://preview.example.org/'
    def route(r):
        if r.request.url==url:
            if local:r.continue_()
            else:r.fulfill(path=str(source),content_type='text/html')
        else:
            errors.append(r.request.url[:60])
            r.abort()
    p.route('**/*',route)
    p.add_init_script("""window.motions=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options) {
      motions.push([this.className,this.tagName,frames[0].transform,options.duration,options.direction]);
      return animate.call(this,frames,options);
    }""")
    p.goto(url)
    g=p.locator
    def action(a):
        return g('body [data-act="'+a+'"]:not(.outgoing *)').first
    def click(a):action(a).click()
    def settle():
        p.wait_for_function("!document.querySelector('.outgoing') && !document.getAnimations().some(a=>a.playState==='running')")
    def snap(n):
        p.mouse.move(0,0)
        settle()
        assert p.evaluate("""document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('.screen,.columns,.top,.bar,.visitor,.planner,.list')].every(e=>e.scrollWidth<=e.clientWidth+1)"""),n
        p.screenshot(path=str(shots/f'{width}-{n}.png'))
    def close():
        p.keyboard.press('Escape')
        expect(g('dialog')).not_to_be_visible()
    def switch(k):
        g(f'main input[data-section={k}]').click()
    def field(k):
        return g(f'main [data-field={k}]')
    def tab(k):
        click(k)
        settle()
    snap('home')
    expect(g('main h1')).to_have_text('Configuración')
    for w in [320,360,375,390,430,620,768,960,961,1024,1280,1440,width]:
        p.set_viewport_size(dict(width=w,height=844 if w<600 else 920))
        assert p.evaluate("""() => {
          const box=s=>document.querySelector(s).getBoundingClientRect();
          const y=s=>(box(s).bottom+box(s).top)/2;
          return document.documentElement.scrollWidth<=innerWidth && box('.book-copy').right < box('.campus').left &&
            Math.abs(y('.lang span')-y('.top'))<1 && Math.abs(y('.lang')-y('.preview'))<1
        }"""),w
    # Reverse halfway through the entrance, then reopen the preview.
    p.evaluate('''async () => {
      document.querySelector('header [data-act=preview]').click();
      await new Promise(resolve=>setTimeout(resolve,80));
      document.querySelector('dialog [data-act=close]').click();
    }''')
    expect(g('dialog')).not_to_be_visible()
    click('account')
    click('home')
    click('sections')
    switch('faq')
    switch('calendar')
    snap('sections')
    expect(g('#count')).to_contain_text('6 de 8')
    if not reduced:
        assert any(a[2]=='translateX(-32px)' for a in p.evaluate('motions'))
        assert any(a[2]=='translateX(32px)' for a in p.evaluate('motions'))
    click('save')
    p.reload()
    click('preview')
    snap('preview')
    expect(g('.results .row')).to_have_count(6)
    g('.search input').fill('calen')
    expect(g('.results .row')).to_have_count(0)
    tab('live')
    expect(g('.results .row')).to_have_count(8)
    tab('work')
    tab('visit-news')
    expect(g('.visitor')).to_contain_text('Ejemplo')
    tab('return')
    close()
    if not reduced:
        assert any(a[1]=='DIALOG' and a[4]=='reverse' for a in p.evaluate('motions'))
    click('identity')
    field('short').fill('IPEM 187 · Demo')
    field('email').fill('wrong')
    click('save')
    expect(field('email')).to_be_focused()
    field('email').fill('demo@example.org')
    field('name').fill('<b>Prueba</b>')
    click('preview')
    expect(g('.visitor .brand span').last).to_have_text('<b>Prueba</b>')
    expect(g('.visitor .brand span b')).to_have_count(0)
    tab('visit-contact')
    expect(g('.visitor')).to_contain_text('demo@example.org')
    close()
    field('short').fill('IPEM 187')
    field('name').fill('José Américo Malanca')
    p.evaluate('window.scrollTo(0,0)')
    snap('identity')
    crest=source.parents[0]/'icon-192.png'
    if not crest.exists():
        import base64,re
        data=base64.b64decode(re.search('image/png;base64,([^"]+)',source.read_text())[1])
        g('#logo').set_input_files(dict(name='logo.png',mimeType='image/png',buffer=data))
    else:g('#logo').set_input_files(crest)
    expect(g('main .logo-edit img')).to_be_visible()
    click('remove')
    expect(g('main .logo-edit img')).to_have_count(0)
    click('home')
    click('mode')
    g('main [value=maintenance]').check()
    field('message_es').fill('Estamos actualizando el sitio. Volvé en un rato.')
    p.evaluate('window.scrollTo(0,0)')
    snap('mode')
    click('preview')
    expect(g('.results')).to_have_count(0)
    snap('maintenance')
    tab('live')
    expect(g('.results .row')).to_have_count(8)
    close()
    click('publish')
    snap('review')
    close()
    click('publish')
    click('confirm')
    expect(g('main h1')).to_have_text('Configuración')
    expect(action('publish')).to_be_disabled()
    click('lang')
    expect(g('main h1')).to_have_text('Settings')
    p.reload()
    expect(g('main h1')).to_have_text('Settings')
    snap('english')
    click('preview')
    expect(g('.maintenance')).to_contain_text('updating')
    click('staff')
    expect(g('main h1')).to_have_text('Account')
    click('home')
    click('mode')
    g('main [value=public]').check()
    click('preview')
    tab('visit-news')
    expect(g('.visitor')).to_contain_text('Nothing published')
    close()
    click('home')
    click('discard')
    click('confirm')
    expect(action('publish')).to_be_disabled()
    click('history')
    click('restore-0')
    click('confirm')
    expect(g('main h1')).to_have_text('Settings')
    expect(action('publish')).to_be_enabled()
    click('preview')
    expect(g('.results .row')).to_have_count(8)
    tab('live')
    expect(g('.maintenance')).to_be_visible()
    close()
    click('reset')
    click('confirm')
    expect(action('publish')).to_be_disabled()
    click('sections')
    switch('news')
    click('all')
    expect(g('#count')).to_contain_text('8 of 8')
    if reduced:assert all(m[3]==0 for m in p.evaluate('motions'))
    # The per-division editor allowed B-only and empty shifts. Reading a tab
    # or editing another year must keep those assignments intact.
    p.evaluate("""() => {
      const key='ipem187.preview.settings.1971';
      const state=JSON.parse(localStorage.getItem(key));
      state.draft.class_shifts={'1A':'M','1B':'T','2A':'M','2B':'M'};
      state.draft.mode='public';
      localStorage.setItem(key,JSON.stringify(state));
    }""")
    p.reload()
    click('divisions')
    g('main [name=divisionShift][value=T]').check()
    expect(g('main .division-line small')).to_have_text(['B only','No classes'])
    expect(action('save')).to_be_disabled()
    g('main [name=year-3][value=A]').check()
    click('home')
    click('mode')
    g('main [value=holiday]').check()
    click('save')
    saved=p.evaluate("JSON.parse(localStorage.getItem('ipem187.preview.settings.1971')).draft")
    assert saved['class_shifts']=={'1A':'M','1B':'T','2A':'M','2B':'M','3B':'M'}
    assert saved['holiday'] and saved['mode']=='public'
    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    p.reload()
    click('sections')
    switch('faq')
    click('save')
    expect(g('#state')).to_contain_text('pestaña')
    assert not errors,errors
    p.close()
    print('PASS',width,'local file' if local else 'isolated origin','reduced' if reduced else 'motion',
          'ES/EN, layout, identity, logo, sections, preview, modes, drafts, history, reset, blocked storage')

with sync_playwright() as pw:
    chromium=pw.chromium.launch(executable_path=which('chromium'))
    check(chromium,360)
    check(chromium,1280,reduced=True)
    chromium.close()
    firefox=pw.firefox.launch()
    check(firefox,390,local=True)
    firefox.close()
