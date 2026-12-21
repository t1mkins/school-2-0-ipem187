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
  .replace(/<p data-i18n="newsDesc">.*?<\/p>/, '<p id="feedNote"></p><button class="live open-staff news-entry" type="button"></button>')
  .replace('<div class="nav-actions">','<div class="nav-actions"><button type="button" class="live open-staff top-entry"></button>')
  .replace('</style>', () => css + '</style>')
  .replace('</head>', '<meta name="referrer" content="no-referrer"></head>')
  .replace('</body>', () => '<template id="paper-flight">'+flight+'</template><dialog id="staff" aria-labelledby="staffTitle"></dialog><script>'+code+'</script></body>');
for (const token of ['IPEM_PROJECT_URL','IPEM_PUBLIC_KEY']) {
  if (template.split(token).length !== 2) throw new Error('Missing or duplicate configuration');
}
const dir = join(root,'dist');
await mkdir(dir,{recursive:true});
const inviteSource = await read('../supabase/functions/invite-staff/index.ts');
const mediaSQL = await read('../supabase/migrations/20261218000500_news_media.sql');
const setup = (await read('setup.html'))
  .replace('MEDIA_SQL',()=>mediaSQL.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('INVITE_SOURCE',()=>inviteSource.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('PORTAL_BASE64',()=>Buffer.from(template).toString('base64'));
await writeFile(join(dir,'setup.html'),setup);
const installer=await read('planner-install.html');
async function installPage(name,file,title,note,result=name+' ready') {
  const sql=await read('../supabase/migrations/'+file);
  const page=installer.replace('MODULE_NAME ready',result).replaceAll('MODULE_NAME',name).replaceAll('INSTALL_TITLE',title)
    .replace('INSTALL_NOTE',note).replace('INSTALL_SQL',()=>sql.replaceAll('&','&amp;').replaceAll('<','&lt;'));
  await writeFile(join(dir,name+'-install.html'),page);
}
await installPage('planner','20261220000100_planner.sql','Календарь и расписание',
  'Скрипт добавляет два общих черновика и их опубликованные версии.');
await installPage('avisos','20261220000200_notices.sql','Объявления · Avisos',
  'Скрипт добавляет объявления для администратора. Требуется установленный модуль фотографий и PDF для новостей.');
await installPage('escuela','20261220000300_school_pages.sql','О школе и контакты · 1.6',
  'Скрипт добавляет два раздела с черновиками для администрации. Требуется установленный модуль фотографий для новостей.','school pages ready');
await installPage('changes','20261221000100_timetable_changes.sql','Разовые изменения расписания · 1.8',
  'Нужен ранее установленный модуль расписания. Скрипт добавляет отдельный черновик и обновляет функции работы с расписанием.');
