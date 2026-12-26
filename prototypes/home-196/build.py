"""Build an offline, synthetic home preview without the connected client."""
from pathlib import Path
import re,json,sys

here=Path(__file__).resolve().parent
root=here.parents[1]
source=(root/'demo/index.html').read_text()
head=source[:source.index('*{box-sizing:border-box}')].replace('School 2.0 | IPEM 187','IPEM 187 · Inicio 1.96 · Demo')
notebook=source[source.index('.planner{position:relative'):].splitlines()[:7]
icons=(root/'portal/client.js').read_text().split('const icons = {')[1].split('};')[0]
icons=dict(re.findall("([a-zA-Z]+):'([^']+)'",icons))
icons.update(dict(menu='M3 6h18M3 12h18M3 18h18',down='M6 9l6 6 6-6',next='M9 5l7 7-7 7',prev='M15 5l-7 7 7 7',
    x='M5 5l14 14M5 19 19 5',world='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2a16 16 0 0 1 0 20 16 16 0 0 1 0-20',
    book='M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'))
js=(here/'home.js').read_text().replace('ICON_PATHS',json.dumps(icons)).replace('PAPER_PLANE',(root/'portal/flight.svg').read_text())
page=head+'\n'.join(notebook)+'\n'+(here/'home.css').read_text()+'''</style></head>
<body><noscript><main class="wrap"><h1>IPEM 187</h1><p>Abrí este archivo en Chrome para probar la maqueta. Open this file in Chrome to try the demo.</p><p>Откройте скачанный файл через Chrome или посмотрите приложенный PDF.</p></main></noscript>
<div id="root"></div><dialog id="sheet" aria-labelledby="heading"></dialog>
<script>'''+js+'</script></body></html>'
assert not re.search(r'sb_secret_|sb_publishable_|supabase\.co|fetch\(|https?://[^\s]+\.(jpg|js|css)',page)
Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').write_text(page)
