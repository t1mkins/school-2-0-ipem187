"""Route only files in the local PWA build. Block all unexpected requests."""
from pathlib import Path
from urllib.parse import urlsplit
from mimetypes import guess_type
from json import loads
from os import getenv
from functools import lru_cache
from time import monotonic

dist=Path(__file__).resolve().parents[1]/'portal/dist/pwa'

@lru_cache
def security_headers(config=None):
    """Apply the global deployment rules to local PWA responses only."""
    rules=loads(config or (dist/'vercel.json').read_bytes())['headers']
    result={h['key']:h['value'] for rule in rules if rule['source']=='/(.*)' for h in rule['headers']}
    csp='Content-Security-Policy'
    if getenv('PWA_REPORT_ONLY')=='1' and csp in result:
        # Only for isolated fixtures. No remote report collector.
        result[csp+'-Report-Only']=result.pop(csp)+'; report-uri /__local_csp'
    return result

def fixture(route,url,html):
    requested=route.request.url.split('?')[0]
    if requested==url:
        headers=security_headers() if 'name="ipem-public-shell"' in html else {}
        return route.fulfill(body=html,content_type='text/html',headers=headers)
    base=urlsplit(url)
    target=urlsplit(requested)
    if target.netloc==base.netloc and target.path.startswith(base.path):
        path=(dist/target.path[len(base.path):]).resolve()
        if dist in path.parents and path.is_file():
            return route.fulfill(path=path,content_type=guess_type(path)[0] or 'application/octet-stream')
    return route.abort()


def wait_until(page, expression, timeout=12000):
    # Playwright's wait_for_function uses eval in the document. Keep the
    # browser policy intact and poll through the automation context instead.
    deadline=monotonic()+timeout/1000
    while monotonic()<deadline:
        if page.evaluate(expression):
            return
        page.wait_for_timeout(50)
    raise AssertionError('Timed out waiting for '+expression)
