import {build} from 'esbuild';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = file => readFile(join(root,file),'utf8');
const js = await build({
  entryPoints:[join(root,'client.js')], bundle:true, platform:'browser',
  format:'iife', minify:true, write:false, target:'es2020', legalComments:'inline'
});
const code = js.outputFiles[0].text;
const css = await read('staff.css');
const flight = await read('flight.svg');
let template = await read('../demo/index.html');
// Remove sample stories from both locations before loading the test feed.
template = template.replace(/<div class="cards">\s*<article (?:id="story-1" )?class="news-card">[\s\S]*?<\/article>\s*<\/div>/g,
  '<div class="cards feed" aria-live="polite"></div>');
if (template.split('class="cards feed"').length !== 3 || template.includes('id="story-1"')) {
  throw new Error('Check demo news markup before building');
}
template = template
  .replace(/<p data-i18n="newsDesc">.*?<\/p>/, '<p id="feedNote"></p><button class="text-link live open-staff" type="button"></button>')
  .replace('class="foot-links">','class="foot-links"><button class="text-link live open-staff" type="button"></button>')
  .replace('</style>', () => css + '</style>')
  .replace('</head>', '<meta name="referrer" content="no-referrer"></head>')
  .replace('</body>', () => '<template id="paper-flight">'+flight+'</template><dialog id="staff" aria-labelledby="staffTitle"></dialog><script>'+code+'</script></body>');
for (const token of ['IPEM_PROJECT_URL','IPEM_PUBLIC_KEY']) {
  if (template.split(token).length !== 2) throw new Error('Missing or duplicate configuration');
}
const dir = join(root,'dist');
await mkdir(dir,{recursive:true});
const rolePatch = await read('../supabase/migrations/20261218000400_staff_roles.sql');
const setup = (await read('setup.html'))
  .replace('STAFF_ROLES_SQL',()=>rolePatch.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('PORTAL_BASE64',()=>Buffer.from(template).toString('base64'));
await writeFile(join(dir,'setup.html'),setup);
