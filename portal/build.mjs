import {build} from 'esbuild';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const read = file => readFile(join(root,file),'utf8');
const app=process.argv.includes('--pwa');
const demo=await read('../demo/index.html');
const paper=demo.slice(demo.indexOf('.planner{position:relative'),demo.indexOf('.planner-head{padding:'));
const js = await build({
  loader:{'.svg':'text','.css':'text'},
  define:{__SETTINGS_PAPER__:JSON.stringify(paper),__IPEM_APP__:String(app)},
  entryPoints:[join(root,'client.js')], bundle:true, platform:'browser',
  absWorkingDir:root, outdir:join(root,'dist/pwa'),metafile:true,
  entryNames:'scripts/[name]-[hash]',chunkNames:'scripts/[name]-[hash]',
  splitting:app,format:app?'esm':'iife', minify:true, write:false, target:'es2020', legalComments:'inline'
});
const code = app?'':js.outputFiles[0].text;
const staffCSS=await read('staff.css')+await read('workspace.css');
const css = await read('public.css')+(app?'':staffCSS)+await read('exams.css')+await read('search.css')+await read('faq.css')+await read('home.css')+(app?await read('pwa/app.css'):'');
const flight = await read('flight.svg');
const launch=(await read('launch.html')).replace('<!-- flight -->',()=>flight);
const launchStyle=await read('launch.css')+await read('loading.css');
// Mark the document before its first paint, even with a streaming HTML response.
// Without scripting the static schedule example remains available.
const start=`<script>
document.documentElement.dataset.starting='';
</script>`;
let template = demo.replace('<meta charset="UTF-8">',tag=>tag+start)
  .replace('<body>',()=>'<body>'+launch+`<script>
window.setTimeout(function(){
 const reload=document.querySelector('#launch button');
 if(reload){reload.hidden=false;reload.onclick=()=>location.reload()}
},10000);
</script>`);
// The connected portal is Spanish-only, including the no-script fallback.
// The independent historical demo can still be used to compare locales.
template=template
  .replace(/<input [^>]*id="english"[^>]*>/,'')
  .replace(/<label for="english".*?<\/label>/,'')
  .replace(/<button [^>]*id="langBtn".*?<\/button>/,'')
  .replace(/<label class="live">[^\n]*id="quickClass".*?<\/label>/,'<span id="previewClass"></span>')
  .replace(/<label class="preview-only">[^\n]*id="paperClass"[\s\S]*?<\/label>/,'<span class="preview-only">1° Año A</span>')
  .replace(/<div class="preview-set g1B">[\s\S]*?<!-- END generated monday -->/,'<!-- END generated monday -->')
  .replaceAll(' Para guardar el idioma, abrí el HTML en un navegador.','')
  .replace(/<span lang="en">[\s\S]*?<\/span>/g,'')
  .replaceAll('Menú / Menu','Menú').replaceAll('Cerrar / Close','Cerrar');
// Remove sample stories from both locations before loading the test feed.
template = template.replace(/<div class="cards">\s*<article (?:id="story-1" )?class="news-card">[\s\S]*?<\/article>\s*<\/div>/g,
  '<div class="cards feed" aria-live="polite"></div>');
if (template.split('class="cards feed"').length !== 3 || template.includes('id="story-1"')) {
  throw new Error('Check demo news markup before building');
}
template = template
  .replace('"navCalendar": "Calendario"', '"navExams": "Exámenes", "navCalendar": "Calendario"')
  .replace('"navCalendar": "Calendar"', '"navExams": "Exams", "navCalendar": "Calendar"')
  .replace('<a href="#news" data-page="news">',`<a href="#exams" data-page="exams">
   <svg class="icon" aria-hidden="true"><path d="M5 3h14v18H5zM9 8h6M9 14l2 2 4-5"/></svg>
   <span data-i18n="navExams"><x-es class="es">Exámenes</x-es><x-en class="en" lang="en">Exams</x-en></span></a><a href="#news" data-page="news">`)
  .replace('<section id="news"', '<section id="faq" class="page wrap"></section><section id="exams" class="page wrap"></section><section id="news"')
  .replace(/<p data-i18n="newsDesc">.*?<\/p>/, '<p id="feedNote"></p><button class="live open-staff news-entry" type="button"></button>')
  .replace('<div class="nav-actions">','<div class="nav-actions"><button type="button" class="live open-staff top-entry"></button>')
  .replace('</style>', () => css + launchStyle + '</style>')
  .replace('</head>', '<meta name="referrer" content="no-referrer"></head>')
  .replace('</body>', () => '<template id="paper-flight">'+flight+'</template><dialog id="staff" aria-labelledby="staffTitle"></dialog><script>'+code+'</script></body>');
template=template.replace(/<x-en\b[^>]*>[\s\S]*?<\/x-en>/g,'');
if (app) template=template.replace('</head>',`
    <meta name="ipem-project" content="IPEM_PROJECT_URL">
    <meta name="ipem-key" content="IPEM_PUBLIC_KEY">
    <meta name="ipem-version" content="1.99.9">
    </head>`);
for (const token of ['IPEM_PROJECT_URL','IPEM_PUBLIC_KEY']) {
  if (template.split(token).length !== 2) throw new Error('Missing or duplicate configuration');
}
const dir = join(root,'dist');
await mkdir(dir,{recursive:true});
if (app) {
  template=template.replace('</head>',`
    <meta name="ipem-public-shell" content="1">
    <link rel="manifest" href="./manifest.webmanifest">
    <link rel="apple-touch-icon" href="./apple-touch-icon.png">
    <meta name="apple-mobile-web-app-title" content="IPEM 187">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    </head>`);
  const {buildApp}=await import('./pwa/build.mjs');
  template=await buildApp(dir,template,js,staffCSS,flight);
}
const inviteSource = await read('../supabase/functions/invite-staff/index.ts');
const mediaSQL = await read('../supabase/migrations/20261218000500_news_media.sql');
const setup = (await read('setup.html'))
  .replace('MEDIA_SQL',()=>mediaSQL.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('INVITE_SOURCE',()=>inviteSource.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('PORTAL_BASE64',()=>Buffer.from(template).toString('base64'));
await writeFile(join(dir,app?'setup-pwa.html':'setup.html'),app?
  setup.replace('Обнови сайт','IPEM 187 · PWA').replace('Открой скачанный index.html в браузере.',
    'Помести index.html в папку pwa рядом с sw.js и manifest.webmanifest. Приложение работает по HTTPS.'):setup);
const installer=await read('planner-install.html');
async function installPage(name,file,title,note,result=name+' ready') {
  const sql=await read('../supabase/migrations/'+file);
  const page=installer.replace('MODULE_NAME ready',result)
    .replace('После этого обнови файлы сайта на хостинге.',name==='settings-fix'?
      'Для исправления записи обновлять сайт не требуется.':'После этого обнови файлы сайта на хостинге.').replaceAll('MODULE_NAME',name).replaceAll('INSTALL_TITLE',title)
    .replace('INSTALL_NOTE',note).replace('INSTALL_SQL',()=>sql.replaceAll('&','&amp;').replaceAll('<','&lt;'));
  await writeFile(join(dir,name+'-install.html'),page);
}
await installPage('planner','20261220000100_planner.sql','Календарь и расписание',
  'Скрипт добавляет два общих черновика и их опубликованные версии.');
await installPage('avisos','20261220000200_notices.sql','Объявления · Avisos',
  'Скрипт добавляет объявления для администратора. Требуется установленный модуль фотографий и PDF для новостей.');
await installPage('escuela','20261220000300_school_pages.sql','О школе и контакты · 1.6',
  'Скрипт добавляет два раздела с черновиками для администрации. Требуется установленный модуль фотографий для новостей.','school pages ready');
await installPage('contraturno','20261222000100_contraturno.sql','Расписание · 1.9.0',
  'Обновление для существующего модуля расписания. Сначала нужен planner ready. Для PWA обнови все файлы сайта из ZIP.');
await installPage('exams','20261223000100_exams.sql','Экзамены · 1.91',
  'Для портала с установленными planner и Contraturno. Добавляет отдельный черновик экзаменов. После выполнения обнови файлы PWA.');
await installPage('faq','20261226000100_faq.sql','Часто задаваемые вопросы · 1.93',
  'Для версии с установленным модулем экзаменов. Обнови все файлы PWA из ZIP. Скрипт добавит шесть вопросов в закрытый черновик. Проверь и опубликуй их через панель администрации.');
await installPage('profiles','20261227000100_profiles.sql','Профили сотрудников · 1.95',
  'Для версии 1.94.1 с расписанием, объявлениями и страницами школы. Сначала выполни этот SQL в Supabase. Затем обнови все файлы PWA.');

await installPage('settings-fix','20261228000200_settings_safeupdate.sql','Сохранение настроек · 1.97.2',
  'Для установленной версии 1.97.1. Скрипт исправляет функцию записи, сохраняя текущий режим сайта.','settings fixed');
await installPage('settings','20261228000100_settings.sql','Центр управления · 1.97.1',
  'Для действующей версии 1.96 с профилями и FAQ. Выполни SQL один раз в проекте школы и проверь результат settings ready. Затем обнови файлы PWA.');
await installPage('academic-options','20261229000100_academic_options.sql','Каникулы и дивизионы · 1.99.5',
  'Для установленного центра настроек 1.97.1 или новее. Скрипт обновляет одну функцию. Режим сайта, роли и расписание сохраняются.','academic options ready');
await installPage('class-shifts','20261229000200_class_shifts.sql','Смены классов · 1.99.6',
  'Для установленной версии 1.99.5. Скрипт обновляет функцию записи настроек. Ранее выбранные классы, каникулы и расписание сохраняются.','class shifts ready');
