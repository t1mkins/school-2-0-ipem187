"""Check a saved standalone file offline, with scripts enabled and disabled."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

from portal import check


def check_links(page, scripted, width):
    get = page.locator

    def follow(link):
        fragment = link.get_attribute("href")
        assert fragment and fragment.startswith("#") and len(fragment) > 1
        link.click()
        expect(get(fragment)).to_be_in_viewport()

    def home():
        follow(get(".brand"))

    for selector in [".actions a", ".quick a", "a.text-link:visible", ".read", ".foot-links a"]:
        links = get(selector)
        assert links.count() > 0
        for link in links.all():
            follow(link)
            home()
    for link in get("nav a").all():
        if width == 360:
            page.click("#menuBtn" if scripted else ".menu-link")
        follow(link)
        if width == 360:
            expect(get("nav")).to_be_hidden()
    home()
    for day in [12, 18, 24]:
        follow(get('.quick a[href="#calendar"]'))
        follow(get(f'#calendarGrid a[href="#date-{day}"]'))
        home()
        if scripted:
            follow(get(f'#agenda a[href="#date-{day}"]'))
            home()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def check_preview(page, width):
    get = page.locator
    assert get(".live:visible").count() == 0
    page.select_option("#paperClass", "4B")
    assert get(".preview-set:visible").count() == 1
    assert get(".preview-set.g4B .lesson:visible").count() == 4
    page.select_option("#paperClass", "1A")
    assert get(".page:visible").count() == 6
    for monday, lesson, empty in [
        ("Lunes", "Ciencias Naturales", "No hay horarios"),
        ("Monday", "Natural Sciences", "No timetable"),
    ]:
        assert get("#previewTitle").inner_text() == monday
        assert lesson in get(".preview-set:visible").inner_text()
        page.click(".actions .primary")
        expect(get("#paper")).to_be_in_viewport()
        assert get(".paper-day:visible").count() == 5
        assert monday in get(".paper-day:visible").first.inner_text()
        assert lesson in get(".paper-day:visible").first.inner_text()
        assert not get(".paper-day small:visible").count()
        page.click("#view-detail")
        assert get(".paper-day small:visible").count() == 20
        page.click("#day-2")
        page.click("#shift-T")
        for year in range(1, 7):
            for division in "AB":
                group = str(year) + division
                page.click("#group-" + group)
                assert get(".paper-group:visible").count() == 1
                assert get(".paper-day:visible").count() == 1
                assert "13:30" in get(f".g{group}.shiftT .paper-day:visible").inner_text()
        page.click("#day-4")
        assert empty in get(".paper-day:visible").inner_text()
        page.click("#view-week")
        assert empty in get(".paper-day:visible").inner_text()
        page.click('#paper [type="reset"]')
        assert get("#group-1A").is_checked()
        assert get(".paper-day:visible").count() == 5
        page.click('label[for="english"]')
        expect(get("#paper")).to_be_in_viewport()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.click(".brand")
    if width == 360:
        page.click(".menu-link")
        page.click(".close-link")
        expect(get("nav")).to_be_hidden()


if __name__ == "__main__":
    html = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "demo/index.html"
    url = html.resolve().as_uri()
    with sync_playwright() as p:
        browser = p.firefox.launch()
        for scripted in [False, True]:
            for width in [360, 1280]:
                page = browser.new_page(viewport={"width": width, "height": 800}, offline=True,
                                        java_script_enabled=scripted, reduced_motion="reduce")
                page.set_default_timeout(5000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                if scripted:
                    check(page, url, width)
                else:
                    page.goto(url)
                    check_preview(page, width)
                check_links(page, scripted, width)
                assert not errors, errors
                print(f"PASS offline file {width}px scripts={scripted}")
                page.close()
        browser.close()
