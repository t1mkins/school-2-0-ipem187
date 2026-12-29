"""Mobile press and release in the built PWA. No external traffic."""
from pwa_assets import wait_until
from shutil import which
from playwright.sync_api import expect, sync_playwright
from interface import fixture, html, mock, url


def check(browser, reduced):
    page = browser.new_page(viewport=dict(width=360, height=780), is_mobile=True, has_touch=True,
                            reduced_motion='reduce' if reduced else 'no-preference', service_workers='block')
    page.set_default_timeout(6000)
    page.route('**/*', lambda route: fixture(route, url, html))
    page.add_init_script(mock)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url + '?role=admin&lang=' + ('en' if reduced else 'es'))
    page.wait_for_selector('#launch', state='detached')
    page.wait_for_timeout(400)
    cdp = page.context.new_cdp_session(page)

    def touch(kind, *points):
        cdp.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=list(points)))

    def keyboard_focus():
        page.keyboard.press('Tab')
        assert page.evaluate("""() => {
            const el=document.activeElement;
            return el.matches(':focus-visible') && getComputedStyle(el).outlineColor==='rgb(120, 19, 51)';
        }""")

    def check_phase(reduced):
        # Chromium may start a transition for native :active before pointerdown.
        # Check each direction at the gesture boundary, not a total event count.
        events = page.evaluate("transitions.splice(0)")
        if reduced:
            assert not events, events
        else:
            assert 'transform' in events, events

    def hold(selector, scroll=False):
        el = page.locator(selector).first
        expect(el).to_be_visible()
        el.scroll_into_view_if_needed()
        box = el.bounding_box()
        def style():
            return el.evaluate("""el => {
                const s=getComputedStyle(el);
                return [s.webkitTapHighlightColor,s.boxShadow,s.transform,el.hasAttribute('data-touch-press')];
            }""")
        idle = style()
        assert idle[0] == 'rgba(0, 0, 0, 0)', (selector, idle)
        x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
        touch('touchStart', dict(x=x, y=y))
        page.wait_for_timeout(240)
        pressed = style()
        assert pressed[3] and '255, 206, 54' in pressed[1], (selector, pressed)
        if el.evaluate("el=>el.matches('button')"):
            assert pressed[2] == (idle[2] if reduced else 'matrix(0.98, 0, 0, 0.98, 0, 0)'), (selector, pressed)
        if selector == '#menuBtn':
            check_phase(reduced)
        if scroll:
            for offset in (40, 100, 180):
                touch('touchMove', dict(x=x, y=y-offset))
            wait_until(page,'scrollY > 0 && !document.querySelector("[data-touch-press]")')
            touch('touchEnd')
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        else:
            touch('touchCancel')
        page.wait_for_timeout(320)
        assert style() == idle, (selector, style(), idle)

    page.evaluate("""() => {
        window.transitions=[];
        document.querySelector('#menuBtn').addEventListener('transitionstart',e=>{
            if(e.target.id==='menuBtn' && e.propertyName==='transform') transitions.push(e.propertyName);
        });
    }""")
    hold('#menuBtn')
    check_phase(reduced)
    hold('.top-entry')
    hold('.mobile-dock a[aria-current]')
    hold('.mobile-dock a[href="#news"]', scroll=True)
    for expanded in ('true', 'false'):
        page.tap('#menuBtn')
        expect(page.locator('#menuBtn')).to_have_attribute('aria-expanded', expanded)
    expect(page.locator('[data-touch-press]')).to_have_count(0)
    page.focus('.top-entry')
    keyboard_focus()
    page.tap('.top-entry')
    page.wait_for_timeout(440)
    hold('.remember-device')
    hold('.sign-in button.primary')
    page.fill('[name=email]', 'staff@example.org')
    page.fill('[name=secret]', 'testtest')
    page.tap('.sign-in button.primary')
    page.wait_for_selector('.panel-quick button')
    page.wait_for_timeout(450)
    hold('.panel-quick button')
    hold('.rail-menu button[aria-current]')
    page.locator('.panel-quick button').first.focus()
    keyboard_focus()
    page.tap('[data-section=account]')
    page.tap('.settings-link')
    page.wait_for_selector('.settings-host [data-act=identity]')
    page.wait_for_timeout(450)
    hold('.settings-host [data-act=identity]')
    assert not errors, errors
    page.close()
    print('PASS 360px, public, login, admin, settings, focus, cancel, reverse, reduced:', reduced)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which('chromium'))
    for reduced in (False, True):
        check(browser, reduced)
    browser.close()
