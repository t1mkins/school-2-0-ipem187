"""Route only files in the local PWA build. Block all unexpected requests."""
from pathlib import Path
from urllib.parse import urlsplit
from mimetypes import guess_type

dist=Path(__file__).resolve().parents[1]/'portal/dist/pwa'

def fixture(route,url,html):
    requested=route.request.url.split('?')[0]
    if requested==url:
        return route.fulfill(body=html,content_type='text/html')
    base=urlsplit(url)
    target=urlsplit(requested)
    if target.netloc==base.netloc and target.path.startswith(base.path):
        path=(dist/target.path[len(base.path):]).resolve()
        if dist in path.parents and path.is_file():
            return route.fulfill(path=path,content_type=guess_type(path)[0] or 'application/octet-stream')
    return route.abort()
