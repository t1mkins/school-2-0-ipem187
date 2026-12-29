// Shared by the standalone mock and the connected, admin-only settings dialog.
export function mountSettings(root,icons,campus,api=null){
const $=s=>root.querySelector(s);
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=k=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const key='ipem187.preview.settings.1971';
const sections={
  schedule:'Horarios|Timetable',calendar:'Calendario|Calendar',exams:'Mesas de examen|Exam dates',
  news:'Noticias|News',avisos:'Avisos|Notices',about:'La escuela|Our school',
  contact:'Contacto|Contact',faq:'Preguntas frecuentes|FAQ'
};
const titles={
  account:'Cuenta|Account',home:'Configuración|Settings',identity:'Identidad institucional|School identity',
  divisions:'Cursos y divisiones|Classes and divisions',
  sections:'Secciones del sitio|Site sections',mode:'Estado del sitio|Site status',
  history:'Historial de cambios|Change history',preview:'Vista previa|Preview',publish:'Revisar cambios|Review changes',
  discard:'Descartar cambios|Discard changes',restore:'Recuperar versión|Restore version',reset:'Reiniciar demo|Reset demo'
};
const modes={
  prototype:['Prototipo|Prototype','Muestra el aviso de prototipo y los ejemplos identificados.|Shows the prototype label and marked examples.'],
  maintenance:['Mantenimiento|Maintenance','Las familias ven un aviso. El personal conserva el acceso.|Families see a notice. Staff keep access.'],
  public:['Público|Public','Solo contenido publicado. Requiere autorización de la escuela.|Published content only. Requires school approval.'],
  holiday:['En vacaciones|School holidays','En el inicio, «¡Felices vacaciones!» reemplaza a las clases. Horarios sigue disponible.|The home page shows “Enjoy your break!” instead of lessons. The timetable stays available.']
};
const fields={
  short:'Nombre corto|Short name',name:'Nombre de la escuela|School name',number:'Número|Number',
  city:'Ciudad|City',address:'Dirección|Address',phone:'Teléfono|Phone',email:'Correo electrónico|Email',
  instagram:'Instagram',facebook:'Facebook',profile_es:'Orientación · Español|Specialization · Spanish',
  profile_en:'Orientación · Inglés|Specialization · English',message_es:'Aviso · Español|Notice · Spanish',
  message_en:'Aviso · Inglés|Notice · English'
};
if(api){
  delete fields.profile_en;
  delete fields.message_en;
  fields.profile_es='Orientación';
  fields.message_es='Aviso';
}
const baseline={
  short:'IPEM 187',name:'José Américo Malanca',number:'187',city:'Córdoba, Argentina',address:'',phone:'',email:'',
  instagram:'',facebook:'',profile_es:'Economía',profile_en:'Economics',logo:'',
  sections:Object.fromEntries(Object.keys(sections).map(id=>[id,true])),
  mode:'prototype',message_es:'Estamos actualizando el sitio. Volvé en un rato.',
  message_en:'We’re updating the site. Please come back soon.'
};
const copy=obj=>JSON.parse(JSON.stringify(obj));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const initial=()=>({lang:'es',live:copy(baseline),draft:copy(baseline),history:[]});
let state=initial(),memory=false;
if(api) state=api.initial;
else try {
  const raw=JSON.parse(localStorage.getItem(key));
  if (raw && Array.isArray(raw.history) && raw.live?.sections && raw.draft?.sections && ['es','en'].includes(raw.lang)) state=raw;
  localStorage.setItem(key,JSON.stringify(state));
} catch {memory=true}
const years=['1','2','3','4','5','6'];
const optionsEnabled=!api || state.academicOptions===true;
const shiftsEnabled=!api || state.classShifts===true;
const shiftNames={M:'Mañana|Morning',T:'Tarde|Afternoon'};
const turnOf=(doc,id)=>doc.class_shifts?.[id]||'*';
const single=v=>v.single_years||'';
let selectedShift='M';
const greeting='¡Felices vacaciones!|Enjoy your break!';
const yearName=y=>t(y+'° Año|Year '+y);
const choices={A:'Solo A|A only',AB:'A y B|A and B'};
const divisionName=letters=>t(choices[letters]||(letters==='B'?'Solo B|B only':'Sin cursos|No classes'));
const currentMode=v=>v.holiday && v.mode!=='maintenance'?'holiday':v.mode;
const statusName=v=>t(modes[currentMode(v)][0]);
const needsUpdate=()=>'<p class="warning">'+t('Instalá la actualización 1.99.5 en Supabase para habilitar esta opción.|Install the 1.99.5 Supabase update to enable this option.')+'</p>';
function normalize(){
  if(!optionsEnabled)return;
  for(const v of [state.live,state.draft,...state.history.map(entry=>entry.data)]){
    v.holiday??=false;
    v.single_years??='';
    if(shiftsEnabled)v.class_shifts=Object.fromEntries(Object.entries(v.class_shifts||{}).sort());
  }
}
normalize();
let work=copy(state.draft);
const dirty=()=>!same(work,state.draft);
const pending=()=>!same(work,state.live);
const t=str=>str.split('|')[state.lang==='es'?0:1]||str.split('|')[0];
const name=k=>t(titles[k]||sections[k]);
const button=(id,body,cls='',label='')=>`<button type="button" data-act="${id}" class="${cls}" ${label?'aria-label="'+esc(t(label))+'"':''}>${body}</button>`;
const logo=v=>v.logo&&/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(v.logo)?
  `<img class="crest" alt="" src="${v.logo}">`:'<span class="crest" aria-hidden="true"></span>';
const brand=v=>`<div class="brand">${logo(v)}<div><b>${esc(v.short)}</b><span>${esc(v.name)}</span></div></div>`;
const main=$('main'), dialog=$('dialog');
let page='home',panel='',selected=0,variant='work',target='',query='',returnFocus,toastTimeout,upload=0;
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const duration=()=>calm.matches?0:250;
function persist() {
  if(api)return;
  try {localStorage.setItem(key,JSON.stringify(state)); memory=false}
  catch {memory=true}
}
function status(){
  return memory?t('Solo en esta pestaña|This tab only'):dirty()?t('Sin guardar|Unsaved changes'):
    pending()?t('Borrador guardado|Draft saved'):t('Sin cambios pendientes|No pending changes');
}
function notify(message) {
  const toast=$('#toast');
  clearTimeout(toastTimeout);
  toast.textContent=t(message);
  toast.classList.add('shown');
  toastTimeout=setTimeout(()=>toast.classList.remove('shown'),2600);
}
function header(){
  if(!api) document.documentElement.lang=state.lang==='es'?'es-AR':'en';
  $('header').innerHTML=`<div class="strip"><div class="wrap spread"><span>${t('Prototipo no oficial|Unofficial prototype')}</span><span>${api?'Panel':'Demo'} · 1.99.9</span></div></div>
    <div class="wrap top spread"><div class="brand">${logo(api?state.live:baseline)}<div><b>${esc(api?state.live.short:baseline.short)}</b><span>${t('Administración|Administration')}</span></div></div>
    <div class="actions">${api?'':button('lang',icon('world')+'<span>'+(state.lang==='es'?'EN':'ES')+'</span>','lang','Cambiar a inglés|Switch to Spanish')}
    ${button('preview',icon('eye')+'<span>'+name('preview')+'</span>','preview',titles.preview)}</div></div>`;
}
function footer(){
  $('footer').innerHTML=`<div class="wrap bar"><div class="status">${icon('draft')}<div><b id="state"></b>
    <small>${t(api?'Los borradores son privados.|Drafts are private.':'Los cambios solo se aplican a esta demo.|Changes apply only to this demo.')}</small></div></div>
    ${button('save',icon('save')+t('Guardar borrador|Save draft'),'outline')}
    ${button('publish',t('Publicar|Publish')+icon('send'),'primary')}</div>`;
  update();
}
function update(){
  $('#state').textContent=status();
  $('footer [data-act=save]').disabled=!dirty();
  $('footer [data-act=publish]').disabled=!pending();
  api?.changed(dirty());
  const discard=$('main [data-act=discard]');
  if(discard) discard.hidden=!(dirty()||pending()||state.hasDraft);
}
const count=v=>Object.values(v.sections).filter(Boolean).length;
function row(id,k,title,sub=''){
  return button(id,`<span class="tile">${icon(k)}</span><span class="copy"><b>${title}</b>${sub?'<small>'+sub+'</small>':''}</span>${icon('next')}`,'row');
}
function book(){
  return `<div class="planner"><div class="rings">${'<i></i>'.repeat(5)}</div><div class="bookmark"></div>
  <div class="book-copy"><span class="place">${icon('pin')}${esc(work.city)}</span>
  <h2>${esc(work.short)}</h2><p>${esc(work.name)}</p></div>${campus}
  <div class="book-foot"><span>${icon('mode')}${statusName(work)}</span>
  ${button('preview',t('Ver sitio|View site')+icon('external'))}</div></div>`;
}
function home(){
  return `<div class="columns"><div>${book()}<p class="local">${icon('lock')}${t(api?'Solo la administración puede editar.|Only administrators can edit.':'Prueba local. El sitio real no cambia.|Local demo. The live site stays unchanged.')}</p></div>
  <div class="list">
  ${row('identity','about',name('identity'),t('Escudo, nombre y contacto|Crest, name and contact'))}
  ${row('sections','web',name('sections'),count(work)+t(' de 8 visibles| of 8 visible'))}
  ${row('mode','mode',name('mode'),statusName(work))}
  ${row('divisions','schedule',name('divisions'),optionsEnabled?divisionSummary():t('Actualización requerida|Update required'))}
  ${row('history','history',name('history'),state.history.length?t('Versiones anteriores|Previous versions'):t('Versión inicial|Initial version'))}
  <div class="aux">${button('discard',icon('restore')+name('discard'))}${api?button('reload',icon('reload')+t('Actualizar|Reload')):button('reset',name('reset'))}</div>
  </div></div>`;
}
function field(k,required=false,type='text',hint=''){
  const long=k.startsWith('message');
  const attrs=`name="${k}" data-field="${k}" maxlength="${long?220:k==='short'?24:k==='phone'?32:k==='email'?254:['facebook','instagram','address'].includes(k)?300:100}" ${required?'required':''}`;
  return `<label class="field">${t(fields[k])}${long?`<textarea ${attrs} rows="3">${esc(work[k])}</textarea>`:
    `<input ${attrs} type="${type}" value="${esc(work[k])}" placeholder="${hint}">`}</label>`;
}
function identity(){
  return `<div class="columns"><section><div class="logo-edit">${logo(work)}<div>
  <input type="file" id="logo" accept="image/png,image/jpeg,image/webp" hidden>
  ${button('photo',icon('picture')+t('Cambiar escudo|Change crest'),'outline')}
  ${work.logo?button('remove',icon('restore')+t('Usar original|Use original')):'<small>PNG, JPG, WebP · 5 MB</small>'}
  </div></div><div class="pair">${field('short',true)}${field('number',true)}</div>${field('name',true)}
  <h2>${t('Orientación|Specialization')}</h2>${field('profile_es')}${api?'':field('profile_en')}</section>
  <section><h2>${name('contact')}</h2>${field('city',true)}${field('address')}${field('phone',false,'tel')}${field('email',false,'email')}
  <h2>${t('Redes sociales|Social media')}</h2>${field('instagram',false,'url','https://…')}${field('facebook',false,'url','https://…')}</section></div>`;
}
function sectionList(){
  return `<div class="columns"><aside><h2 id="count"></h2>
  <p>${t('Si ocultás una sección, deja de aparecer en el menú, el inicio y la búsqueda de la vista previa. Conservás su contenido.|Hidden sections disappear from the preview menu, home page and search. Their content is kept.')}</p>
  ${button('all',icon('eye')+t('Mostrar todas|Show all'),'outline')}</aside>
  <div class="list">${Object.keys(sections).map(k=>`<label class="switch">${icon(k)}<span>${name(k)}</span>
  <input type="checkbox" role="switch" data-section="${k}" ${work.sections[k]?'checked':''}><i></i></label>`).join('')}</div></div>`;
}
function refreshCount(){
  $('#count').textContent=count(work)+t(' de 8 visibles| of 8 visible');
  $('[data-act=all]').disabled=count(work)===8;
}
// Keep the other shift intact, including old assignments with B only or no class.
function lettersFor(v,y,shift){
  const letters=single(v).includes(y)?['A']:['A','B'];
  return letters.filter(letter=>['*',shift].includes(turnOf(v,y+letter))).join('');
}
function divisionSummary(){
  if(!shiftsEnabled)return (12-single(work).length)+t(' divisiones · 1° a 6°| divisions · Years 1–6');
  return Object.keys(shiftNames).map(k=>t(shiftNames[k])+' · '+years.reduce((n,y)=>n+lettersFor(work,y,k).length,0)).join(' / ');
}
function setDivisions(y,letters){
  const other=selectedShift==='M'?'T':'M';
  const kept=shiftsEnabled?lettersFor(work,y,other):'';
  if(shiftsEnabled){
    for(const letter of ['A','B']){
      const here=letters.includes(letter),there=kept.includes(letter);
      if(here===there)delete work.class_shifts[y+letter];
      else work.class_shifts[y+letter]=here?selectedShift:other;
    }
    work.class_shifts=Object.fromEntries(Object.entries(work.class_shifts).sort());
  }
  const onlyA=!(letters+kept).includes('B');
  work.single_years=years.filter(year=>year===y?onlyA:single(work).includes(year)).join('');
}
function divisionRows(){
  return years.map(y=>{
    const letters=lettersFor(work,y,selectedShift);
    const title=yearName(y)+(shiftsEnabled?' · '+t(shiftNames[selectedShift]):'');
    return `<div class="division-line" role="radiogroup" aria-label="${title}">
      <b>${yearName(y)}${choices[letters]?'':'<small>'+divisionName(letters)+'</small>'}</b>
      ${Object.entries(choices).map(([value,label])=>`<label><input type="radio" name="year-${y}" data-year="${y}" value="${value}" ${letters===value?'checked':''}><span>${t(label)}</span></label>`).join('')}
    </div>`;
  }).join('');
}
function divisions(){
  if(!optionsEnabled)return needsUpdate();
  return `<div class="narrow division-list">
    ${shiftsEnabled?`<div class="division-shift" role="radiogroup" aria-label="${t('Turno|Shift')}">
      ${Object.entries(shiftNames).map(([k,label])=>`<label><input type="radio" name="divisionShift" value="${k}" ${selectedShift===k?'checked':''}><span>${t(label)}</span></label>`).join('')}
    </div>`:`<p class="warning">${t('Instalá la actualización 1.99.6 en Supabase para elegir los turnos.|Install the 1.99.6 Supabase update to choose shifts.')}</p>`}
    <div class="division-rows">${divisionRows()}</div>
    <p class="local">${icon('lock')}${t('Si ocultás una división, su horario se conserva.|Hiding a division keeps its timetable intact.')}</p>
  </div>`;
}
function mode(){
  return `<div class="columns"><div><h2>${t('Acceso de visitantes|Visitor access')}</h2>
  ${optionsEnabled?'':needsUpdate()}
  <div role="radiogroup" aria-label="${name('mode')}" class="modes">${Object.entries(modes).filter(([id])=>optionsEnabled||id!=='holiday').map(([id,[title,desc]])=>
    `<label><input name="mode" type="radio" value="${id}" ${currentMode(work)===id?'checked':''}><span><b>${t(title)}</b><small>${t(desc)}</small></span></label>`).join('')}</div></div>
  <section><h2>${t('Aviso de mantenimiento|Maintenance notice')}</h2>
  ${field('message_es',true)}${api?'':field('message_en',true)}<small>${t('Se muestra únicamente durante el mantenimiento.|Shown only during maintenance.')}</small></section></div>`;
}
const when=v=>v.time?new Date(v.time).toLocaleString(t('es-AR|en-GB'),{dateStyle:'medium',timeStyle:'short'}):t('Versión inicial|Initial version');
function historyPage(){
  return `<div class="narrow"><h2>${t(api?'Versión publicada|Published version':'Versión activa en la demo|Active demo version')}</h2>${brand(state.live)}
  <p>${t('Al recuperar una versión, reemplazás el borrador. Podés revisarla antes de publicar.|Restoring replaces your draft. Review it before publishing.')}</p>
  ${state.history.map((v,i)=>row('restore-'+i,'restore',when(v),esc(v.data.short)+' · '+statusName(v.data)+' · '+count(v.data)+'/8')).join('')||
  '<small>'+t('Todavía no hay versiones anteriores.|No previous versions yet.')+'</small>'}</div>`;
}
const pages={home,identity,divisions,sections:sectionList,mode,history:historyPage,
  account:()=>`<div class="narrow">${brand(baseline)}<p>${t('Cuenta de demostración · Administración|Demo account · Administrator')}</p>
  ${row('home','gear',name('home'),t('Administrá el portal escolar|Manage the school portal'))}</div>`};

// Both directions use the same distance and time. Outgoing layers are inert snapshots.
const levels={account:0,home:1,identity:2,divisions:2,sections:2,mode:2,history:2};
function swap(host,html,dir){
  if(!duration()||!dir||!host.firstElementChild){host.innerHTML=html;return}
  const prev=host.firstElementChild;
  // Prevent a fast return tap from stacking snapshots.
  const surface=host.closest('dialog')||(api?$('.settings-body'):document.body);
  surface.querySelector(':scope > .outgoing')?.remove();
  const box=prev.getBoundingClientRect();
  const ghost=prev.cloneNode(true);
  ghost.inert=true;
  ghost.setAttribute('aria-hidden','true');
  for(const el of ghost.querySelectorAll('[id],[name]')){el.removeAttribute('id');el.removeAttribute('name')}
  ghost.classList.add('outgoing');
  const origin=surface===dialog?dialog.getBoundingClientRect():{left:0,top:0};
  Object.assign(ghost.style,{position:surface===dialog?'absolute':'fixed',top:box.top-origin.top+'px',
    left:box.left-origin.left+'px',width:box.width+'px',margin:0});
  surface.append(ghost);
  const offset=n=>({opacity:0,transform:'translateX('+n*dir*32+'px)'});
  const center={opacity:1,transform:'translateX(0px)'};
  const timing={duration:duration(),easing:'cubic-bezier(.22,.75,.3,1)'};
  ghost.animate([center,offset(-1)],timing).finished.then(()=>ghost.remove());
  host.innerHTML=html;
  host.firstElementChild.animate([offset(1),center],timing);
}
function render(dir=0){
  header();
  const parent=page==='home'?'account':'home';
  const back=page==='account'?'':button(parent,icon('back')+name(parent),'back');
  swap(main,`<div class="wrap screen">${back}<h1 tabindex="-1">${name(page)}</h1>${pages[page]()}</div>`,dir);
  footer();
  if(page==='sections') refreshCount();
}
function go(id){
  if(api&&id==='account'){api.leave();return}
  const old=page;
  if(id===page)return;
  page=id;
  upload++;
  render(Math.sign(levels[id]-levels[old]));
  (api?$('.settings-body'):window).scrollTo(0,0);
  $('main h1').focus({preventScroll:true});
}
function differences(a,b){
  const changes=[];
  for(const k of Object.keys(fields)) if(a[k]!==b[k])changes.push(t(fields[k]));
  if(a.logo!==b.logo)changes.push(t('Escudo|Crest'));
  for(const k in sections)if(a.sections[k]!==b.sections[k])changes.push(name(k)+' · '+(b.sections[k]?t('Visible'):t('Oculta|Hidden')));
  for(const shift of shiftsEnabled?Object.keys(shiftNames):['*']){
    for(const y of years){
      const letters=lettersFor(b,y,shift);
      if(lettersFor(a,y,shift)!==letters)
        changes.push([yearName(y),shiftsEnabled?t(shiftNames[shift]):'',divisionName(letters)].filter(Boolean).join(' · '));
    }
  }
  if(currentMode(a)!==currentMode(b)||a.mode!==b.mode)changes.push(name('mode')+' · '+statusName(b));
  return '<ul>'+changes.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
}
const examples={
  schedule:'Lunes · 08:00 · Matemática|Monday · 08:00 · Mathematics',calendar:'12 de marzo · Reunión de familias|12 March · Family meeting',
  news:'Una feria para aprender a emprender|An entrepreneurship fair',avisos:'Cambio de aula para 2° B|Room change for Year 2 B',
  exams:'18 de marzo · 09:00 · Historia|18 March · 09:00 · History',faq:'¿Cómo consulto mi horario? Elegí tu curso en Inicio.|How do I find my timetable? Choose your class on Home.'
};
const previewData=()=>variant==='work'?work:state.live;
function results(v){
  const clean=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const items=Object.keys(sections).filter(k=>v.sections[k]&&clean(name(k)).includes(clean(query.trim())));
  return items.map(k=>row('visit-'+k,k,name(k))).join('')||'<p>'+t('No hay secciones para mostrar.|No sections to display.')+'</p>';
}
function visitor(){
  const v=previewData();
  let body='';
  if(v.mode==='maintenance'){
    body=`<div class="maintenance">${campus}<h2>${t('Sitio en mantenimiento|Site under maintenance')}</h2><p>${esc(v['message_'+state.lang])}</p>
      ${button('staff',icon('account')+t('Acceso del personal|Staff access'),'outline')}</div>`;
  }else if(target&&v.sections[target]){
    let content='';
    if(target==='contact'){
      content=['address','city','phone','email','instagram','facebook'].filter(k=>v[k]).map(k=>`<p><b>${t(fields[k])}</b><br>${esc(v[k])}</p>`).join('');
    }else if(target==='about'){
      content=`<p>${esc(v.name)} · N° ${esc(v.number)}</p><p>${esc(v['profile_'+state.lang])}</p>`;
    }else if(api){
      const items=api.summary(target,single(v),v.class_shifts||{});
      content=items.length?items.map(x=>'<p>'+esc(x)+'</p>').join(''):
        '<p>'+t('Los contenidos publicados aparecerán al habilitar la sección.|Published content appears when this section is enabled.')+'</p>';
    }else content=v.mode==='prototype'?'<small>'+t('Ejemplo|Example')+'</small><p>'+t(examples[target])+'</p>':
      '<p>'+t('Todavía no hay contenido publicado.|Nothing published yet.')+'</p>';
    body=button('return',icon('back')+t('Inicio|Home'),'back')+'<h2>'+name(target)+'</h2>'+content;
  }else{
    body=`<div class="visitor-heading"><h2>${v.holiday?t(greeting):esc(v.short)}</h2><p>${esc(v.city)}</p></div>
    <label class="search">${icon('search')}<input type="search" aria-label="${t('Buscar secciones|Search sections')}" placeholder="${t('Buscar secciones|Search sections')}" value="${esc(query)}"></label>
    <div class="results">${results(v)}</div>`;
  }
  return `<div class="visitor">${v.mode==='prototype'?'<small>'+t('Prototipo no oficial|Unofficial prototype')+'</small>':''}${brand(v)}${body}</div>`;
}
function review(){
  const data=panel==='restore'?state.history[selected].data:work;
  const messages={
    publish:api?'Estos cambios se aplicarán al portal para todas las familias.|These changes will apply to the portal for all families.':'Solo se actualiza la demo en este navegador. No se publica en internet.|This only updates the demo in this browser. Nothing goes online.',
    discard:'El borrador volverá a la última versión publicada en la demo.|The draft will return to the last published demo version.',
    restore:'Esta versión reemplazará el borrador. La vista publicada no cambiará.|This version will replace the draft. The published view will stay unchanged.',
    reset:'Se borrarán los ajustes, borradores y versiones locales de esta demo.|Local settings, drafts and history for this demo will be cleared.'
  };
  const labels={publish:api?'Publicar cambios|Publish changes':'Publicar en la demo|Publish in demo',discard:'Descartar|Discard',restore:'Recuperar borrador|Restore draft',reset:'Reiniciar demo|Reset demo'};
  const changes=panel==='publish'?differences(state.live,work):panel==='restore'?differences(work,data):'';
  return `<p>${t(messages[panel])}</p>${changes}
    ${panel==='publish'&&data.mode==='public'?'<p class="warning">'+t('El modo público real requiere autorización de la escuela.|A real public launch requires school approval.')+'</p>':''}
    ${button('confirm',icon('check')+t(labels[panel]),'primary wide')}${button('close',t('Cancelar|Cancel'),'wide')}`;
}
let closing=false,opening;
function show(id){
  if(dialog.open)return;
  panel=id;
  returnFocus=root.activeElement;
  variant='work'; target=''; query='';
  const preview=panel==='preview';
  dialog.className=preview?'viewer':'confirm';
  dialog.innerHTML=`<div class="sheet"><div class="spread dialog-head"><h2 id="dialog-title">${name(id)}</h2>
  ${button('close',icon('x'),'square','Cerrar|Close')}</div>
  ${preview?`<div class="tabs">${button('work',t('Borrador|Draft'))}${button('live',t('Publicado|Published'))}</div>
    <div class="scroll"><div class="display">${visitor()}</div></div><small class="demo">${t(api?'Vista previa · Resumen de secciones|Preview · Section summary':'Simulación local · No es el sitio real|Local simulation · Not the live site')}</small>`:
    '<div class="scroll review">'+review()+'</div>'}</div>`;
  if(preview) markTab();
  dialog.showModal();
  dialog.classList.add('shown');
  opening=moveDialog(false);
}
function markTab(){
  for(const tab of dialog.querySelectorAll('.tabs button'))tab.setAttribute('aria-pressed',tab.dataset.act===variant);
}
function previewPage(dir){
  markTab();
  swap($('.display'),visitor(),dir);
  $('.scroll').scrollTop=0;
}
function moveDialog(reverse){
  const phone=matchMedia('(max-width:620px)').matches;
  return dialog.animate([{opacity:0,transform:phone?'translateY(68px)':'translateY(20px) scale(.97)'},{opacity:1,transform:'none'}],
    {duration:duration(),direction:reverse?'reverse':'normal',easing:'cubic-bezier(.2,.74,.25,1)'});
}
async function closePanel(){
  if(!dialog.open||closing)return;
  closing=true;
  dialog.classList.remove('shown');
  if(opening?.playState==='running' && duration()){
    opening.reverse();
    await opening.finished;
  }else await moveDialog(true).finished;
  dialog.close(); dialog.replaceChildren();
  closing=false;panel='';
  if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
}
dialog.addEventListener('cancel',e=>{e.preventDefault();closePanel()});
dialog.addEventListener('click',e=>{if(e.target===dialog)closePanel()});
function validate(){
  for(const k of Object.keys(fields)){
    const value=work[k].trim();
    const check=document.createElement('input');
    check.type=k==='email'?'email':'text';check.value=value;
    const missing=['short','name','number','city','message_es','message_en'].includes(k)&&!value;
    const badURL=['instagram','facebook'].includes(k)&&value&&!/^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i.test(value);
    const badPhone=k==='phone'&&value&&(!/^[+]?[0-9() .-]+$/.test(value)||!/^[0-9]{6,15}$/.test(value.replace(/[^0-9]/g,'')));
    const badProfile=api&&['instagram','facebook'].includes(k)&&value&&!new RegExp('^https://(www[.])?'+k+'[.]com/[a-zA-Z0-9_@./-]+$').test(value);
    const badEmail=api&&k==='email'&&value&&!/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$/.test(value);
    if(api)work[k]=value;
    if(!missing&&!badURL&&!badPhone&&!badProfile&&!badEmail&&check.checkValidity())continue;
    go(k.startsWith('message')?'mode':'identity');
    const el=$('main [name="'+k+'"]');
    el.setCustomValidity(t(badPhone?'Revisá el teléfono.|Check the phone number.':badProfile?'Usá el enlace completo al perfil de esta red.|Enter the full profile link for this network.':missing?'Completá este campo.|Complete this field.':badURL?'Usá un enlace https:// válido.|Use a valid https:// link.':'Revisá el correo.|Check the email address.'));
    el.focus(); el.reportValidity();
    return false;
  }
  return true;
}
async function photo(file){
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){
    notify('Usá PNG, JPG o WebP de hasta 5 MB.|Use a PNG, JPG or WebP up to 5 MB.');return;
  }
  const token=++upload;
  try {
    const img=await createImageBitmap(file);
    if(token!==upload||dialog.open){img.close();return}
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=200;
    const scale=200/Math.max(img.width,img.height);
    const w=img.width*scale,h=img.height*scale;
    canvas.getContext('2d').drawImage(img,(200-w)/2,(200-h)/2,w,h);
    img.close();
    work.logo=canvas.toDataURL('image/png');
    render();
    if(duration())$('.logo-edit .crest').animate([{opacity:0,transform:'scale(.85)'},{opacity:1,transform:'none'}],{duration:duration()});
  } catch {notify('No se pudo leer la imagen.|Could not read this image.')}
}
let sending=false;
async function commit(action){
  if(sending)return;
  sending=true;
  const surface=$('.settings-body');
  surface.inert=true;
  const doc=action==='restore'?state.history[selected].data:work;
  try {
    const response=await api.write(action==='restore'?'save':action,state,doc);
    if(!main.isConnected)return;
    state={...response,lang:state.lang};
    normalize();
    work=copy(state.draft);
    if(action==='save'||page==='home')render();else go('home');
    notify(action==='publish'?'Cambios publicados|Changes published':action==='discard'?'Borrador descartado|Draft discarded':
      action==='restore'?'Borrador recuperado|Draft restored':'Borrador guardado|Draft saved');
  }catch(e){
    if(!main.isConnected)return;
    const msg=e.code==='P0001'?'La configuración cambió. Copiá tus cambios y volvé a cargar desde Configuración.|Settings changed. Copy your changes and reload from Settings.':
      e.code==='P1971'?'Revisá el borrador en Contacto o recuperá los datos actuales antes de publicar.|Check the Contact draft or restore the current details before publishing.':
      e.code==='22023'?'Revisá los datos, el teléfono y los enlaces de las redes sociales.|Check your details, phone number and social links.':
      /UPDATE requires a WHERE clause/i.test(e.message||'')?
        'La base de datos bloqueó el cambio. Instalá la corrección SQL 1.97.2 en Supabase.|The database blocked this change. Install the 1.97.2 SQL fix in Supabase.':
      !navigator.onLine?'Sin conexión. Volvé a intentar cuando tengas internet.|You’re offline. Try again when you’re connected.':
      e.code?'La base de datos rechazó el cambio. Revisá la configuración.|The database rejected the change. Check the settings.':
      'No pudimos confirmar el cambio. Volvé a cargar la configuración para verificarlo.|We couldn’t confirm the change. Reload Settings to check it.';
    const warning=root.querySelector('.warning-save')||document.createElement('p');
    warning.className='warning-save warning';warning.setAttribute('role','alert');
    warning.textContent=t(msg);
    main.querySelector('h1').after(warning);
    surface.scrollTop=0;
  }finally{
    sending=false;surface.inert=false;
  }
}
function save(){
  if(api)return commit('save');
  state.draft=copy(work);
  persist();update();
  notify(memory?'Guardado solo en esta pestaña.|Saved in this tab only.':'Borrador guardado|Draft saved');
}
async function confirm(){
  const id=panel;
  await closePanel();
  if(api)return commit(id);
  if(id==='publish'){
    state.history.unshift({time:state.time||null,data:state.live});
    state.history=state.history.slice(0,5);
    state.time=Date.now();state.live=copy(work);
  }else if(id==='restore')work=copy(state.history[selected].data);
  else if(id==='discard')work=copy(state.live);
  else if(id==='reset'){state={...initial(),lang:state.lang};work=copy(state.live)}
  state.draft=copy(work);
  persist();
  if(page==='home')render();else go('home');
  notify(memory?'Solo en esta pestaña|This tab only':id==='publish'?'Demo actualizada|Demo updated':
    id==='restore'?'Borrador recuperado|Draft restored':id==='discard'?'Cambios descartados|Changes discarded':'Demo reiniciada|Demo reset');
}
root.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.field){el.setCustomValidity('');work[el.dataset.field]=el.value;update()}
  if(el.matches('.search input')){query=el.value;$('.results').innerHTML=results(previewData())}
});
root.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='logo')photo(el.files[0]);
  if(el.dataset.section){work.sections[el.dataset.section]=el.checked;refreshCount()}
  if(el.name==='divisionShift'){
    selectedShift=el.value;
    $('.division-rows').innerHTML=divisionRows();
    return;
  }
  if(el.dataset.year){
    setDivisions(el.dataset.year,el.value);
    el.closest('.division-line').querySelector('small')?.remove();
  }
  if(el.name==='mode'){
    // Holidays share the saved site's visibility rules. Never promote a prototype
    // to public because of an intermediate click or a maintenance window.
    if(optionsEnabled)work.holiday=el.value==='holiday';
    work.mode=el.value==='holiday'?(state.draft.mode==='public'?'public':'prototype'):el.value;
  }
  update();
});
root.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-act]');
  if(!btn||closing||btn.disabled||btn.closest('.outgoing'))return;
  const id=btn.dataset.act;
  if(Object.hasOwn(pages,id)){go(id);return}
  if(id.startsWith('visit-')){
    const k=id.slice(6);
    if(previewData().mode==='maintenance'||!previewData().sections[k])return;
    target=k;previewPage(1);$('.display .back').focus({preventScroll:true});return;
  }
  if(id.startsWith('restore-')){selected=Number(id.slice(8));show('restore');return}
  switch(id){
    case 'reload':if(api)api.reload();break;
    case 'lang':
      $('#toast').classList.remove('shown');
      state.lang=state.lang==='es'?'en':'es';persist();render(state.lang==='en'?1:-1);$('[data-act=lang]').focus({preventScroll:true});break;
    case 'photo':$('#logo').click();break;
    case 'remove':
      upload++;
      if(duration())await $('.logo-edit .crest').animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(.85)'}],{duration:duration()}).finished;
      work.logo='';render();break;
    case 'all':
      root.querySelectorAll('main [data-section]').forEach(el=>{el.checked=work.sections[el.dataset.section]=true});
      refreshCount();update();break;
    case 'save':if(validate())save();break;
    case 'publish':if(validate())show(id);break;
    case 'discard':case 'reset':case 'preview':show(id);break;
    case 'close':closePanel();break;
    case 'staff':await closePanel();go('account');break;
    case 'return':target='';previewPage(-1);$('.search input').focus({preventScroll:true});break;
    case 'live':case 'work':
      if(id!==variant){variant=id;query='';target='';previewPage(id==='live'?1:-1)}break;
    case 'confirm':confirm();break;
  }
});
if(!api)window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
render();

return {back(){
  if(sending||closing)return;
  if(dialog.open)closePanel();
  else if(page==='home')api.leave();
  else go('home');
},destroy(){upload++;clearTimeout(toastTimeout);if(dialog.open)dialog.close()}};
}
