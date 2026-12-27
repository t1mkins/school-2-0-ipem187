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
script = (here/'settings.js').read_text().replace('export function mountSettings','function mountSettings')
script += '\nmountSettings(document,'+json.dumps(icons)+','+json.dumps((here/'school.svg').read_text())+');'
page = head+paper+(here/'settings.css').read_text()+'''</style></head>
<body>
<noscript>Prototipo no oficial · Abrí este archivo en Chrome o Firefox con JavaScript. Open this file in Chrome or Firefox with JavaScript. Включите JavaScript и откройте файл в браузере.</noscript>
<header></header><main></main><footer></footer>
<dialog aria-labelledby="dialog-title"></dialog>
<div id="toast" role="status"></div>
<script>'''+script+'</script></body></html>'
assert not re.search(r'sb_secret_|sb_publishable_|supabase\.co|fetch\(|<script src=',page)
Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').write_text(page)
