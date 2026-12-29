import {siteName} from '../site.js';
// Select only the public planner fields. Never persist an RPC response, user,
// auth header, private draft, photo or document in the offline store.
const fields={
  faq:['id','category','title_es','title_en','detail_es','detail_en'],
  schedule:['id','group','subgroup','shift','day','start','end','kind','title_es','title_en','room','teacher'],
  exams:['id','date','time','group','shift','title_es','title_en','room','teacher'],
  calendar:['id','date','time','title_es','title_en','detail_es','detail_en']
};
function project(part,items) {
  if (!Array.isArray(items)) return null;
  return items.map(row=>Object.fromEntries(fields[part].map(k=>[k,String(row[k]??'')])));
}
export function createApp({projectUrl,element,icon,tr}) {
  const base=new URL('./',location.href);
  const storage='ipem187:public:v1:'+base.href+':'+new URL(projectUrl).hostname;
  const key=new URL('published-planner.json',base).href;
  const supported=window.isSecureContext && /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator;
  const standalone=matchMedia('(display-mode: standalone)');
  let ready=false,installed=standalone.matches||!!navigator.standalone;
  let prompt=null,failed=false,snapshot=null,offline=!navigator.onLine;
  const tray=element('div','','app-status');
  const line=element('div','','wrap');
  const note=element('div');
  const retry=element('button','','text-link');
  retry.type='button';
  line.append(note,retry);
  tray.setAttribute('role','status');
  tray.append(line);
  document.querySelector('header').after(tray);
  const menu=element('button','','app-link');
  const footer=element('button','','app-link');
  byId('nav').append(menu);
  document.querySelector('.foot-links').append(footer);
  const help=element('dialog','','app-help');
  help.setAttribute('aria-labelledby','app-title');
  document.body.append(help);
  const title=()=>tr('Instalar aplicación','Install app');
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    navigator.platform==='MacIntel' && navigator.maxTouchPoints>1;
  const date=t=>new Date(t).toLocaleString(tr('es-AR','en-GB'),{
    timeZone:'America/Argentina/Cordoba',dateStyle:'short',timeStyle:'short'});
  function stamp() {
    if (!snapshot?.faq && !snapshot?.exams && snapshot?.schedule && snapshot.calendar && date(snapshot.schedule.saved)===date(snapshot.calendar.saved)) {
      return tr('Horarios y calendario','Timetable and calendar')+' · '+date(snapshot.schedule.saved);
    }
    const parts=[];
    for (const part of ['schedule','calendar','exams','faq']) {
      const entry=snapshot?.[part];
      if (entry) parts.push((part==='faq'?'FAQ':part==='exams'?tr('Exámenes','Exams'):part==='schedule'?tr('Horarios','Timetable'):tr('Calendario','Calendar'))+' · '+date(entry.saved));
    }
    return parts.join('  /  ');
  }
  function render() {
    for (const button of [menu,footer]) {
      button.hidden=installed;
      button.replaceChildren(icon('install'),title());
    }
    document.body.classList.toggle('app-offline',!navigator.onLine);
    document.body.classList.toggle('app-stale',offline);
    for (const part of ['schedule','calendar','exams','faq']) {
      document.body.classList.toggle('missing-'+part,offline && !snapshot?.[part]);
    }
    tray.hidden=!offline;
    if (offline) {
      const text=stamp();
      note.replaceChildren(element('strong',navigator.onLine?
        tr('No se pudo actualizar','Could not refresh'):tr('Sin conexión','Offline')),
        element('small',text?tr('Última copia en hora de Córdoba','Last saved in Córdoba time')+' · '+text:
          tr('No hay horarios, calendario, exámenes ni preguntas guardados en este dispositivo.','No timetable, calendar, exams or FAQ saved on this device.')));
      retry.replaceChildren(icon('reload'),tr('Reintentar','Retry'));
      for (const part of ['news','announcements','contact','about','schedule','calendar','exams','faq']) {
        const page=byId(part);
        let message=page.querySelector('.app-required');
        if (!message) {
          message=element('p','','app-required');
          page.prepend(message);
        }
        message.hidden=!!snapshot?.[part] || (navigator.onLine && !(part in fields));
        message.textContent=navigator.onLine?
          tr('No pudimos cargar esta sección. Volvé a intentarlo.','Could not load this section. Try again.'):
          tr('Conectate a internet para ver esta sección.','Connect to the internet to view this section.');
      }
    }
    if (help.open) describe();
  }
  function describe() {
    const head=element('div','','course-head');
    const brand=element('div','','app-brand');
    const heading=element('h2',siteName());
    heading.id='app-title';
    brand.append(element('span','','crest'),heading);
    const close=element('button','×');
    close.type='button';
    close.setAttribute('aria-label',tr('Cerrar','Close'));
    close.onclick=()=>help.close();
    head.append(brand,close);
    const body=element('div','','app-copy');
    body.append(element('h3',tr('Tu agenda en la pantalla de inicio','Your planner on the home screen')));
    if (!supported) {
      body.append(element('p',tr('Abrí el sitio publicado por HTTPS en Chrome o Safari.','Open the HTTPS website in Chrome or Safari.')));
    } else if (prompt) {
      const install=element('button',title(),'btn primary');
      install.prepend(icon('install'));
      install.onclick=async()=>{
        const choice=prompt;
        prompt=null;
        help.close();
        try { await choice.prompt(); await choice.userChoice; }
        catch { showHelp(); }
      };
      body.append(install);
    } else {
      const steps=element('ol');
      const messages=apple?[
        tr('Abrí el portal en Safari y tocá Compartir.','Open the portal in Safari and tap Share.'),
        tr('Elegí Agregar a inicio y confirmá con Agregar.','Choose Add to Home Screen, then tap Add.')
      ]:/Android/.test(navigator.userAgent)?[
        tr('Abrí el portal en Chrome y tocá el menú ⋮.','Open the portal in Chrome and tap the ⋮ menu.'),
        tr('Elegí Agregar a la pantalla principal y después Instalar.','Choose Add to Home screen, then Install.')
      ]:[
        tr('Abrí el portal en Chrome o Edge.','Open the portal in Chrome or Edge.'),
        tr('Usá el ícono de instalación de la barra de direcciones o el menú del navegador.',
           'Use the install icon in the address bar or the browser menu.')
      ];
      for (const text of messages) steps.append(element('li',text));
      body.append(steps);
    }
    const text=stamp();
    const status=failed||!supported?tr('El acceso sin conexión no está disponible.','Offline access is unavailable.'):
      !ready?tr('Preparando el acceso sin conexión…','Preparing offline access…'):
      text?tr('Guardado para usar sin conexión · Hora de Córdoba','Saved for offline use · Córdoba time')+'\n'+text:
        tr('Todavía no hay una copia guardada.','No saved copy yet.');
    body.append(element('p',status,'app-saved'),element('small',tr('Para leer noticias y avisos o ingresar al panel necesitás internet.',
      'News, notices and staff sign-in require internet.')));
    help.replaceChildren(head,body);
  }
  function showHelp() {
    if (byId('nav').classList.contains('open')) {
      toggleMenu(false);
      byId('menuBtn').focus();
    }
    describe();
    if (!help.open) help.showModal();
  }
  menu.onclick=footer.onclick=showHelp;
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    prompt=event;
    if (help.open) describe();
  });
  window.addEventListener('appinstalled',()=>{
    installed=true;
    prompt=null;
    help.close();
    render();
  });
  byId('langBtn').addEventListener('click',render);
  if (supported) {
    navigator.serviceWorker.register(new URL('sw.js',base),{scope:base.href,updateViaCache:'none'})
      .then(reg=>{
        const worker=reg.installing;
        worker?.addEventListener('statechange',()=>{
          if (worker.state==='redundant' && !reg.active) {failed=true;render()}
        });
        return navigator.serviceWorker.ready;
      }).then(()=>{ready=true;render()}).catch(()=>{failed=true;render()});
  }
  render();
  let writing=Promise.resolve();
  async function read() {
    if (!supported) return null;
    try {
      await writing;
      const hit=await caches.match(key,{cacheName:storage});
      return hit?await hit.json():null;
    } catch { return null; }
  }
  function save(data) {
    const next={...snapshot};
    if(data.settings?.sections){
      const config=data.settings;
      const keys=['short','name','number','city','mode','profile_es','profile_en','logo'];
      if(config.mode==='maintenance')keys.push('message_es','message_en');
      next.settings=Object.fromEntries(keys.map(k=>[k,String(config[k]??'')]));
      next.settings.holiday=config.holiday===true;
      next.settings.single_years=config.single_years||'';
      next.settings.class_shifts=Object.fromEntries(Object.entries(config.class_shifts||{})
        .filter(([id,turn])=>/^[1-6][AB]$/.test(id) && ['M','T'].includes(turn)));
      next.settings.sections=Object.fromEntries(['news','avisos','contact','about',...Object.keys(fields)]
        .map(k=>[k,config.sections[k]!==false]));
    }
    for (const part of Object.keys(fields)) {
      if(next.settings?.mode==='maintenance'||next.settings?.sections[part]===false){next[part]=null;continue}
      if (!Object.hasOwn(data,part)) continue;
      const rows=project(part,data[part]);
      next[part]=rows?{saved:Date.now(),rows}:null;
    }
    snapshot=next;
    offline=!navigator.onLine;
    render();
    if (!supported) return;
    writing=writing.then(async()=>{
      const cache=await caches.open(storage);
      await cache.put(key,new Response(JSON.stringify(next),{headers:{'Content-Type':'application/json'}}));
    }).catch(()=>{failed=true;render()});
  }
  return {
    save,
    async fallback() {
      const copy=snapshot||await read();
      if (snapshot && snapshot!==copy) return null;
      snapshot=copy;
      offline=true;
      render();
      return {settings:copy?.settings,faq:copy?.faq?.rows??false,exams:copy?.exams?.rows??false,schedule:copy?.schedule?.rows??null,calendar:copy?.calendar?.rows??null};
    },
    connect(refresh) {
      retry.onclick=refresh;
      // Some browsers resume an offline tab without dispatching "online".
      // Check the local flag only while disconnected, without sending requests.
      let check;
      let disconnected=false;
      function checkConnection() {
        clearTimeout(check);
        if (!navigator.onLine) {
          if (!disconnected) {
            disconnected=offline=true;
            render();
          }
          if (!document.hidden) check=setTimeout(checkConnection,2000);
        } else if (disconnected) {
          disconnected=false;
          render();
          refresh();
        }
      }
      for (const event of ['online','offline','pageshow']) window.addEventListener(event,checkConnection);
      document.addEventListener('visibilitychange',checkConnection);
      checkConnection();
    }
  };
}
