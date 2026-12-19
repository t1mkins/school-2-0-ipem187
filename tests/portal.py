"""Exercise the standalone portal over loopback. Requires Python and Playwright."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright


def check(page, url, width):
    mobile = width == 360
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())  # optional web fonts
    page.goto(url, wait_until="domcontentloaded")
    get = page.locator

    ids = get("[id]").evaluate_all("nodes => nodes.map(n => n.id)")
    assert len(ids) == len(set(ids)), "Duplicate fragment targets"
    icons = get("nav a svg use").evaluate_all("""nodes => nodes.map(node =>
        document.querySelector(node.getAttribute('href')).id)""")
    assert len(icons) == len(set(icons)) == 7

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url
        assert "undefined" not in get("body").inner_text()

    def navigate(target):
        if mobile:
            page.click("#menuBtn")
            assert get("#menuBtn").get_attribute("aria-expanded") == "true"
        page.click(f'nav [data-page="{target}"]')
        get("#" + target).wait_for()
        assert get("#menuBtn").get_attribute("aria-expanded") == "false"
        fits()

    if mobile:
        page.click("#menuBtn")
        page.keyboard.press("Escape")
        assert get("#menuBtn").get_attribute("aria-expanded") == "false"
        page.click("#menuBtn")
        page.mouse.click(10, 600)
        assert get("#menuBtn").get_attribute("aria-expanded") == "false"

    for lang, monday, day, subject, empty in [
        ("es-AR", "Lunes", "Miércoles", "Ciencias Naturales", "No hay horarios"),
        ("en", "Monday", "Wednesday", "Natural Sciences", "No timetable"),
    ]:
        assert get("html").get_attribute("lang") == lang
        assert ("Prototipo no oficial" if lang == "es-AR" else "Unofficial prototype") in get(".topline").inner_text()
        assert get("#previewTitle").inner_text() == monday
        assert get("#previewLessons .lesson").count() == 4
        navigate("schedule")
        page.click('[data-view="week"]')
        assert get("#scheduleTable").is_visible() != mobile
        assert get("#scheduleCards").is_visible() == mobile
        assert get("#scheduleTable thead th").count() == 6
        assert get("#scheduleTable tbody tr").count() == 7
        assert get(".schedule-day").count() == 5
        assert get(".schedule-day-title").first.text_content().startswith(monday)
        assert get(".lesson-subject").first.text_content() == subject
        assert get("#scheduleTable tbody td").first.text_content().startswith(subject)
        assert get("#classSelect option").count() == 12
        assert day in get("#daySelect").text_content()
        page.select_option("#classSelect", "4B")
        page.click('[data-shift="T"]')
        page.select_option("#daySelect", "2")
        assert day in get("#scheduleInfo").inner_text()
        assert "13:30" in get("#results").inner_text()
        assert get("#quickClass").input_value() == "4B"
        assert get(".schedule-day").count() == 1
        week = get(".lesson-subject").all_text_contents()
        assert all(get("#scheduleTable tbody td").nth(i).text_content().startswith(s)
                   for i, s in enumerate(week))
        page.click('[data-view="detail"]')
        assert get("#scheduleTable tbody tr td:nth-child(3)").all_text_contents() == week
        assert get(".lesson-subject").all_text_contents() == week
        assert ("Docente de ejemplo" if lang == "es-AR" else "Sample teacher") in get("#results").inner_text()
        fits()
        page.click("#langBtn")
        assert get("#classSelect").input_value() == "4B"
        assert get("#daySelect").input_value() == "2"
        assert get('[data-shift="T"]').get_attribute("aria-pressed") == "true"
        assert get('[data-view="detail"]').get_attribute("aria-pressed") == "true"
        assert get(".lesson-subject").all_text_contents() != week
        page.click("#langBtn")
        page.select_option("#classSelect", "6B")
        page.select_option("#daySelect", "4")
        for mode in ["detail", "week"]:
            page.click(f'[data-view="{mode}"]')
            assert empty in get("#scheduleEmpty").inner_text()
            assert not get("#results").is_visible()
            fits()
        page.click("#resetFilters")
        assert get("#results").is_visible()
        assert get("#classSelect").input_value() == "1A"
        assert get("#daySelect").input_value() == "all"
        navigate("calendar")
        assert get(".cal-day:has(span) b").all_text_contents() == ["12", "18", "24"]
        assert get("#eventList time b").all_text_contents() == ["12", "18", "24"]
        assert ("Viernes · Ejemplo" if lang == "es-AR" else "Friday · Example") in get("#date-12").inner_text()
        for date in [12, 18, 24]:
            page.click(f'a.cal-day[href="#date-{date}"]')
            page.wait_for_function("id => document.activeElement.id === id", arg=f"date-{date}")
            assert get("#eventList [data-selected]").get_attribute("id") == f"date-{date}"
            assert get("#calendarGrid [aria-current]").get_attribute("href") == f"#date-{date}"
            page.wait_for_function("""() => {
                const rect = document.activeElement.getBoundingClientRect();
                return rect.top >= document.querySelector('header').getBoundingClientRect().bottom &&
                       rect.bottom <= innerHeight;
            }""")
            if mobile:
                page.click(".back-month")
                page.wait_for_function("scrollY === 0 && document.activeElement.id === 'month'")
                assert not get("#eventList [data-selected]").count()
        for target in ["news", "announcements", "about", "contact", "home"]:
            navigate(target)
        assert get(".event b").all_text_contents() == ["12", "18", "24"]
        page.select_option("#quickClass", "3B")
        assert get("#classSelect").input_value() == "3B"
        preview = get("#previewLessons span").all_text_contents()
        page.click("#openPreview")
        get("#schedule").wait_for()
        assert get("#classSelect").input_value() == "3B"
        assert get("#daySelect").input_value() == "0"
        assert get(".lesson-card:not(.break-card) .lesson-subject").all_text_contents() == preview
        page.go_back()
        get("#home").wait_for()
        page.click("#langBtn")
        page.reload(wait_until="domcontentloaded")
        assert get("html").get_attribute("lang") != lang
    assert not errors, errors
    print(f"PASS {width}px ES/EN")


def check_motion(page, width):
    # Capture events, including short transitions that finish before click() returns.
    page.evaluate("""() => {
        window.effects = [];
        document.addEventListener('animationstart', e => effects.push(e.animationName));
        document.addEventListener('transitionrun', e => {
            if (e.propertyName === 'transform') {
                if (e.target.matches('nav')) effects.push('menu');
                if (e.target.matches('.turns')) effects.push('selector');
            }
        });
    }""")
    for preference, target in [("no-preference", "schedule"), ("reduce", "news")]:
        page.emulate_media(reduced_motion=preference)
        # Flush queued events from the preceding preference before measuring.
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        page.evaluate("effects.length = 0")
        if width == 360:
            page.click("#menuBtn")
        page.click(f'nav [data-page="{target}"]')
        page.locator("#" + target).wait_for()
        if preference == "no-preference":
            page.click('[data-view="detail"]')
            expected = ["page-in", "update-in", "selector", "menu" if width == 360 else "mark-tab"]
            page.wait_for_function("names => names.every(n => effects.includes(n))", arg=expected)
        else:
            page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
            assert not page.evaluate("effects"), page.evaluate("effects")
            assert not page.evaluate("document.getAnimations().length")
    print(f"PASS {width}px motion and reduced motion")


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parents[1] / "demo")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=which("chromium"))
        for width in (360, 1280):
            page = browser.new_page(viewport={"width": width, "height": 800})
            check(page, f"http://127.0.0.1:{server.server_port}", width)
            check_motion(page, width)
            page.close()
        browser.close()
        server.shutdown()
