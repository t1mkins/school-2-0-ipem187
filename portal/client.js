import {placeholder} from './loading.js';
import {publicSite,siteName} from './site.js';
import {homePage} from './home.js';
import {faqPage} from './faq.js';
import {portalSearch} from './search.js';
import {examBoard} from './exams.js';
import {createApp} from './pwa/app.js';
import {myCourse} from './my-course.js';
import {schoolPages} from './school-pages.js';
import {notices} from './notices.js';
import {recoveryCallback,staffSession} from './staff-session.js';
import {publicPlan} from './plan-public.js';
import {storyReader} from './reader.js';
import {newsMedia} from './media.js';
import {PostgrestClient} from '@supabase/postgrest-js';

const recovery=recoveryCallback();
const config=name=>document.querySelector('meta[name="ipem-'+name+'"]').content;
const projectUrl=__IPEM_APP__?config('project'):'IPEM_PROJECT_URL';
const publicKey=__IPEM_APP__?config('key'):'IPEM_PUBLIC_KEY';
const device=staffSession(projectUrl);
// Public requests stay anonymous even when staff are signed in.
const headers={apikey:publicKey};
const supabase=new PostgrestClient(projectUrl+'/rest/v1',{headers});
const storage={
  async download(path) {
    const response=await fetch(projectUrl+'/storage/v1/object/ipem-news/'+path,{headers});
    if (!response.ok) throw new Error('Unavailable');
    return {data:await response.blob()};
  }
};
const es = () => document.documentElement.lang.startsWith('es');
const tr = (spanish,english) => es() ? spanish : english;
let role = null;
const roleName=()=>role==='admin'?tr('Administración','Administration'):tr('Personal','Staff');
let articles = [];
let feedMessage = 'loading';
let feedRequest = 0;

function element(tag,text='',cls='') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
}
function button(text,action,cls='text-link') {
  const node = element('button',text,cls);
  node.type='button';
  node.onclick=()=>action();
  return node;
}
const icons = {
  world:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2a16 16 0 0 1 0 20 16 16 0 0 1 0-20',
  x:'M5 5l14 14M5 19 19 5',
  next:'M9 5l7 7-7 7',
  mode:'M12 2v10M6 5a9 9 0 1 0 12 0',
  save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
  web:'M3 4h18v16H3zM3 9h18M9 9v11M6 6.5h.1M9 6.5h.1',
  send:'M21 3 3 10l8 3 3 8 7-18ZM11 13 21 3',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
  gear:'M10 3h4l1 2 2 1 2-.5 2 3.5-1.5 2v2l1.5 2-2 3.5-2-.5-2 1-1 2h-4l-1-2-2-1-2 .5-2-3.5 1.5-2v-2L3 9l2-3.5L7 6l2-1zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',

  down:'M6 9l6 6 6-6',
  content:'M4 4h13v16H4zM8 8h5M8 12h5M20 7v12',
  academic:'M2 9l10-5 10 5-10 5L2 9zm4 2v6q6 5 12 0v-6m4-2v8',
  install:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
  about:'M2 21h20M4 21V9l8-6 8 6v12M10 21v-6h4v6M7 11h1m8 0h1M12 3V1',
  contact:'M5 3h15v18H5zM3 7h4M3 12h4M3 17h4M15 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 8a4 4 0 0 1 8 0',
  phone:'M4 3h4l2 5-3 2a16 16 0 0 0 7 7l2-3 5 2v4q0 2-3 1C10 20 4 14 3 6Q2 3 4 3Z',
  pin:'M20 10Q20 15 12 22 4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  picture:'M3 4h18v16H3zM3 17l5-6 4 4 3-3 6 6M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  mail:'M3 5h18v14H3zM3 6l9 7 9-7',
  team:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a7 6 0 0 1 14 0M17 5a3 3 0 0 1 0 6m1 4q4 1 4 5',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Zm-4 10 3 3 5-6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  check:'m5 12 5 5L20 6',
  home:'m3 10 9-7 9 7v10H15v-7H9v7H3z',
  account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',
  external:'M5 19 19 5M6 5h13v13',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  eyeOff:'M3 3l18 18M4 7q-1 2-2 5 7 12 16 6M8 5q8-3 14 7l-2 3M9 9q-2 6 6 6',
  eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  schedule:'M4 4h16v16H4zM4 9h16M4 14h16M10 4v16',
  avisos:'M3 9h5l12-5v16L8 15H3zM8 9v6m-3 0 2 6h4l-2-6',
  faq:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.6 2.6Q12 12.5 12 14M12 17v.2',
  exams:'M5 3h14v18H5zM9 8h6M9 14l2 2 4-5',
  calendar:'M3 6h18v15H3zM7 3v6m10-6v6M3 11h18',
  back:'M20 12H4m6-6-6 6 6 6',
  add:'M12 4v16M4 12h16',
  logout:'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  edit:'m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4',
  archive:'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  restore:'M4 10a8 8 0 1 1 1 7M4 4v6h6M12 9v4l3 2',
  remove:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  draft:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4',
  news:'M5 4h16v15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8h2m0-4v15a2 2 0 0 0 2 2M9 8h8m-8 4h8m-8 4h5',
  reload:'M4 10a8 8 0 1 1 1 7M4 4v6h6'
};
function icon(key) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('class','icon');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',icons[key]);
  svg.append(path);
  return svg;
}
function tool(key,text,action,cls='') {
  const node=button(text,action,'tool '+cls);
  node.prepend(icon(key));
  return node;
}
const localized = (row,field) => row.content[field+(es()?'_es':'_en')] || row.content[field+(es()?'_en':'_es')];
const titleFor = row => String(localized(row,'title') || tr('Sin título','Untitled'));

const media=newsMedia({storage,element,icon,tr});
function renderAccess() {
  const action=role?tr('Abrir mi panel','Open my panel'):tr('Iniciar sesión','Sign in');
  const detail=role?roleName():tr('Personal de '+siteName(),siteName()+' staff');
  for (const entry of document.querySelectorAll('.open-staff')) {
    const maintenance=entry.closest('.maintenance');
    entry.title=maintenance || document.body.classList.contains('site-maintenance')?action:action+' · '+detail;
    entry.setAttribute('aria-label',entry.title);
    entry.setAttribute('aria-haspopup','dialog');
    const label=element('span');
    entry.replaceChildren(icon('account'),label);
    if (entry.classList.contains('top-entry')) {
      label.textContent=role?tr('Mi panel','My panel'):tr('Ingresar','Sign in');
    } else if (maintenance) {
      label.textContent=action;
    } else {
      label.append(element('b',action),element('small',detail));
      entry.append(icon('arrow'));
    }
  }
}
function renderFeed() {
  media.resetFeed();
  renderAccess();
  document.querySelector('#feedNote').textContent=tr('Publicaciones del portal de prueba','Test portal publications');
  for (const root of document.querySelectorAll('.feed')) {
    const compact=!!root.closest('#home');
    root.replaceChildren();
    if (feedMessage) {
      const text = feedMessage==='loading' ? tr('Cargando noticias…','Loading news…')
        : feedMessage==='empty' ? tr('Todavía no hay noticias publicadas.','No news has been published yet.')
        : tr('No se pudieron cargar las noticias.','News could not be loaded.');
      if (feedMessage==='loading') {
        root.append(placeholder(text,'news'));
        continue;
      }
      const note=element('div','','feed-message');
      note.append(element('p',text));
      if (feedMessage==='error') note.append(button(tr('Reintentar','Retry'),refresh));
      root.append(note);
    }
    for (const row of compact ? articles.slice(0,3) : articles) {
      const article=element('article','','news-card');
      const copy=element('div','','news-body');
      const text=localized(row,'body').trim().replace(/\s+/g,' ');
      const limit=compact?150:260;
      const excerpt=text.length>limit?text.slice(0,limit).replace(/\s+\S*$/,'')+'…':text;
      copy.append(element('div',[dateFor(row),row.byline].filter(Boolean).join(' · '),'meta'),element('h3',titleFor(row)));
      media.feed(copy,row.content,compact);
      copy.insertBefore(element('p',excerpt),copy.querySelector('.story-documents'));
      copy.append(reader.linkFor(row,compact));
      article.append(copy);
      root.append(article);
    }
  }
  board.render();
  schoolInfo.render();
  reader.sync();
}

function dateFor(row,dateStyle='medium') {
  return new Date(row.published_at).toLocaleDateString(es()?'es-AR':'en-GB',
    {timeZone:'America/Argentina/Cordoba',dateStyle});
}

async function published(archive=false,db=supabase) {
  async function request(columns) {
    const q=db.from('publications').select(columns).eq('kind','news').order('published_at',{ascending:false});
    return archive?q:q.is('archived_at',null);
  }
  const columns='id,content,version,published_at,archived_at';
  const response=await request(columns+',byline');
  // Preserve the feed when updating the site before installing the profile module.
  return ['42703','PGRST204'].includes(response.error?.code)?request(columns):response;
}
async function refresh() {
  const serial=++feedRequest;
  const {data,error}=await published();
  if (serial!==feedRequest) return;
  media.clearPhotos();
  articles=error ? [] : data;
  feedMessage=error ? 'error' : articles.length ? '' : 'empty';
  renderFeed();
}
// Keep the footer links and icons in sync with the bilingual main navigation.
const faq=faqPage({element,icon,tr});
const footerLinks=document.querySelector('.foot-links');
footerLinks.replaceChildren(...Array.from(document.querySelectorAll('#nav a:not([href="#home"])'),link=>{
  const copy=link.cloneNode(true);
  copy.removeAttribute('data-page');
  copy.removeAttribute('aria-current');
  copy.className='';
  return copy;
}));
const school=document.querySelector('footer .foot>div');
school.className='foot-brand';
const logo=element('span','','crest');
logo.setAttribute('aria-hidden','true');
school.prepend(logo);

homePage({element,icon,tr});
const course=myCourse({element,icon,tr,projectUrl});
// Planner data and section visibility come from one request. Keep sample
// contents behind the launch layer until we know what may be shown.
const launchLayout=location.hash==='#exams' || /^#(calendar$|month$|event-|date-)/.test(location.hash)
  ? 'dates' : course.selected && (!location.hash || location.hash==='#home') ? 'lesson' : 'week';
byId('launch').dataset.layout=launchLayout;
document.body.classList.add('site-pending');
const site=publicSite({element,tr,course});
const app=__IPEM_APP__?createApp({projectUrl,element,icon,tr}):null;
let finder;
const refreshSearch=()=>finder?.refresh();
const exams=examBoard({element,icon,tr,course});
const publicPlanner=publicPlan({site,faq,refreshSearch,course,exams,element,icon,tr,supabase,app});
const board=notices({refreshSearch,course,element,icon,tr,supabase,media,tool});
const schoolInfo=schoolPages({element,icon,tool,tr,media,supabase});
course.listen(()=>{board.render();exams.follow()});
const reader=storyReader({element,icon,tr,media,titleFor,localized,dateFor,
  stories:()=>articles,status:()=>feedMessage,retry:refresh});
finder=portalSearch({faq,element,icon,tr,course,publicPlanner,exams,board,reader,dateFor,
  news:()=>articles,feedStatus:()=>feedMessage});
document.querySelector('#langBtn').addEventListener('click',renderFeed);
renderFeed();

let loading;
function staffStyle(){
  if (!__IPEM_APP__ || document.querySelector('#staff-style')) return;
  return new Promise((resolve,reject)=>{
    const link=element('link');
    link.id='staff-style';
    link.rel='stylesheet';
    link.href=config('staff-style');
    link.onload=resolve;
    link.onerror=()=>{link.remove();reject(new Error('Staff style unavailable'))};
    document.head.append(link);
  });
}
function loadStaff(){
  if (!loading) loading=Promise.all([import('./staff.js'),staffStyle()])
    .then(([module])=>module.createStaff({
      placeholder,projectUrl,publicKey,device,siteName,site,tr,es,element,icons,icon,localized,titleFor,
      dateFor,published,refresh,renderFeed,loadPublic,faq,exams,publicPlanner,
      articles:()=>articles,publicBoard:board,publicPages:schoolInfo,
      accessChanged:next=>{if (!next) media.clearPhotos();role=next;renderAccess()}
    })).catch(error=>{loading=null;throw error});
  return loading;
}
let opening=false;
async function openStaff(callback){
  if (opening) return;
  opening=true;
  const entries=document.querySelectorAll('.open-staff');
  entries.forEach(btn=>btn.setAttribute('aria-busy','true'));
  try {
    const desk=await loadStaff();
    if (callback) await desk.recover(callback);
    else await desk.open();
  } catch {
    const notice=element('dialog','','staff-error');
    const retry=button(tr('Reintentar','Retry'),()=>{notice.close();openStaff(callback)},'btn primary');
    notice.append(element('p',tr('No se pudo abrir el panel. Revisá tu conexión.',
      'Could not open the panel. Check your connection.')),retry,
      button(tr('Cerrar','Close'),()=>notice.close()));
    notice.onclose=()=>notice.remove();
    document.body.append(notice);
    notice.showModal();
  } finally {
    opening=false;
    entries.forEach(btn=>btn.removeAttribute('aria-busy'));
  }
}
document.querySelectorAll('.open-staff').forEach(btn=>btn.onclick=()=>{
  if (document.querySelector('#nav').classList.contains('open')) document.querySelector('#menuBtn').click();
  openStaff();
});
if (recovery) openStaff(recovery);
else if (device.remembered && (!app || navigator.onLine)) loadStaff().then(desk=>desk.resume()).catch(()=>{});
function finishLaunch(){
  const root=document.documentElement;
  if(!root.hasAttribute('data-starting'))return;
  const layer=byId('launch');
  root.removeAttribute('data-starting');
  if(matchMedia('(prefers-reduced-motion:reduce)').matches){
    layer.remove();
    return;
  }
  layer.inert=true;
  layer.classList.add('leaving');
  layer.addEventListener('transitionend',e=>{if(e.target===layer)layer.remove()});
  setTimeout(()=>layer.remove(),300);
}
let latestLoad=0;
function loadPublic() {
  const run=++latestLoad;
  publicPlanner.load().finally(()=>{
    if(run!==latestLoad)return;
    site.apply();
    renderAccess();
    reader.sync();
    refreshSearch();
    finishLaunch();
  });
  if (app && !navigator.onLine) return;
  schoolInfo.load();
  board.load();
  refresh();
}
app?.connect(loadPublic);
loadPublic();
