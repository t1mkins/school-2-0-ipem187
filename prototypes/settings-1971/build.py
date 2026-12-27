"""Bundle only static artwork, type and the offline settings demo."""
from pathlib import Path
import json
import re
import sys

here = Path(__file__).resolve().parent
root = here.parents[1]
demo = (root/'demo/index.html').read_text()
head = demo[:demo.index('*{box-sizing:border-box}')].replace(
    'School 2.0 | IPEM 187', 'IPEM 187 · Configuración · Demo 1.97.1')
paper = demo[demo.index('.planner{position:relative'):demo.index('.planner-head{padding:')]
paths = (root/'portal/client.js').read_text().split('const icons = {')[1].split('};')[0]
icons = dict(re.findall("([a-zA-Z]+):'([^']+)'", paths))
icons.update(world='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2a16 16 0 0 1 0 20 16 16 0 0 1 0-20',
             x='M5 5l14 14M5 19 19 5',next='M9 5l7 7-7 7',
             mode='M12 2v10M6 5a9 9 0 1 0 12 0',
             save='M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
             web='M3 4h18v16H3zM3 9h18M9 9v11M6 6.5h.1M9 6.5h.1',
             send='M21 3 3 10l8 3 3 8 7-18ZM11 13 21 3',
             history='M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
             gear='M10 3h4l1 2 2 1 2-.5 2 3.5-1.5 2v2l1.5 2-2 3.5-2-.5-2 1-1 2h-4l-1-2-2-1-2 .5-2-3.5 1.5-2v-2L3 9l2-3.5L7 6l2-1zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z')
script = (here/'settings.js').read_text().replace('ICON_PATHS',json.dumps(icons)).replace('CAMPUS_SVG',(here/'school.svg').read_text())
page = head+paper+(here/'settings.css').read_text()+'''</style></head>
<body>
<noscript>Prototipo no oficial · Abrí este archivo en Chrome o Firefox con JavaScript. Open this file in Chrome or Firefox with JavaScript. Включите JavaScript и откройте файл в браузере.</noscript>
<header></header><main></main><footer></footer>
<dialog aria-labelledby="dialog-title"></dialog>
<div id="toast" role="status"></div>
<script>'''+script+'</script></body></html>'
assert not re.search(r'sb_secret_|sb_publishable_|supabase\.co|fetch\(|<script src=',page)
Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').write_text(page)
