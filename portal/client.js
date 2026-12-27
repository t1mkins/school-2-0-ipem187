import {publicSite,siteName} from './site.js';
import {schoolSettings} from './settings.js';
import {homePage} from './home.js';
import {staffProfiles} from './profiles.js';
import {staffWorkspace} from './staff-workspace.js';
import {faqPage} from './faq.js';
import {portalSearch} from './search.js';
import {examBoard} from './exams.js';
import {newsDesk,missingLanguages} from './news-desk.js';
import {createApp} from './pwa/app.js';
import {myCourse} from './my-course.js';
import {accountSecurity,recoveryCallback} from './account-security.js';
import {schoolPages} from './school-pages.js';
import {notices} from './notices.js';
import {staffSession} from './staff-session.js';
import {publicPlan} from './plan-public.js';
import {planAdmin} from './plan-admin.js';
import {storyReader} from './reader.js';
import {newsMedia} from './media.js';
import {createClient} from '@supabase/supabase-js';

const recovery=recoveryCallback();
const projectUrl = 'IPEM_PROJECT_URL';
const device=staffSession(projectUrl);
const client=auth=>createClient(projectUrl,'IPEM_PUBLIC_KEY',{auth});
const supabase=client(device.auth);
const media=newsMedia({supabase,element,icon,tr:(a,b)=>tr(a,b),run,changed:()=>{dirty=true}});
const panelVersion=__IPEM_APP__?'Panel 1.98.2 · PWA':'Panel 1.98.2';
const dialog = document.querySelector('#staff');
const title = element('h2');
title.id='staffTitle';
const body = element('div');
const feedback = element('p','','feedback');
feedback.setAttribute('role','status');
const close = button('×',()=>{if (canLeave()) dialog.close()},'text-link exit');
const head=element('div','','staff-head');
const crest=element('span','','crest');
crest.setAttribute('aria-hidden','true');
const brand=element('div');
brand.append(element('small','IPEM 187'),title);
const panelSearch=button('',()=>{if (canLeave()) return dashboard('find')},'panel-find');
panelSearch.hidden=true;
head.append(crest,brand,panelSearch,close);
const rail=element('div','','staff-rail');
const paper=element('div','','staff-paper');
const pageArea=element('div','','staff-scroll');
paper.append(feedback,body);
pageArea.append(paper);
dialog.append(rail,head,pageArea);

const es = () => document.documentElement.lang.startsWith('es');
const tr = (spanish,english) => es() ? spanish : english;
const access = () => tr('Ingreso del personal','Staff sign-in');
let role = null;
let identity = '';
let section = 'home';
let dirty = false;
let goBack = null;
let searchText = '';
let draftFilter='all';
let lastSavedDraft=null;
const roleName=()=>role==='admin'?tr('Administración','Administration'):tr('Redacción','News desk');
const canLeave=()=>!dirty || window.confirm(tr('¿Salir sin guardar los cambios?','Leave without saving your changes?'));
window.addEventListener('beforeunload',e=>{
  if (dirty) { e.preventDefault(); e.returnValue=''; }
});
let invitation = false;
let busy = false;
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
  node.onclick=()=>run(action);
  return node;
}
function group(...children) {
  const div = element('div','','actions');
  div.append(...children);
  return div;
}
function field(form,name,caption,type='text',value='') {
  const label = element('label',caption);
  const input = element(type==='textarea' ? 'textarea':'input');
  if (type!=='textarea') input.type=type;
  input.name=name;
  input.required=true;
  input.value=value;
  label.append(input);
  form.append(label);
  return input;
}
function submit(form,text,action,...extras) {
  const send = element('button',text,'btn primary');
  send.type='submit';
  form.onsubmit=e=>{e.preventDefault();run(action)};
  form.append(group(send,...extras));
}
function screen(heading,...children) {
  goBack=null;
  dirty=false;
  dialog.classList.toggle('wide',!!role);
  title.textContent=role ? roleName() : heading;
  close.textContent=role ? tr('Ver sitio','View site') : '×';
  if (role) close.append(icon('external'));
  close.setAttribute('aria-label',role ? close.textContent : tr('Cerrar','Close'));
  panelSearch.hidden=!role;
  if (role) {
    panelSearch.setAttribute('aria-label',tr('Buscar en el panel','Search the panel'));
    panelSearch.replaceChildren(icon('search'));
    navigation();
  }
  else rail.replaceChildren();
  feedback.textContent='';
  body.replaceChildren(...children);
  if (role && heading) body.prepend(element('h2',heading,'sheet-heading'));
  dialog.scrollTop=pageArea.scrollTop=0;
  pageArea.tabIndex=-1;
  pageArea.focus({preventScroll:true});
}
async function result(request) {
  const {data,error}=await request;
  if (error) throw error;
  return data;
}
async function run(action) {
  if (busy) return;
  busy=true;
  feedback.textContent='';
  const disabled = [...dialog.querySelectorAll(':is(button,input,textarea,select):enabled')];
  disabled.forEach(node=>node.disabled=true);
  try { await action(); }
  catch (error) {
    const accessError = error.code==='42501' || error.status===401;
    if (accessError && role) await endSession();
    dialog.scrollTop=pageArea.scrollTop=0;
    if (['about','contact'].includes(section) && role==='admin') return schoolInfo.showError(section,error.code);
    if (section==='avisos' && role==='admin') return board.showError(error.code);
    const planning=['schedule','calendar','exams','faq'].includes(section) && role==='admin';
    if (planning && section==='faq' && ['PGRST202','42883','22023'].includes(error.code) && !body.querySelector('.plan-form,.plan-review')) {
      screen(planner.names().faq,tool('reload',tr('Actualizar','Refresh'),()=>dashboard('faq')));
      feedback.textContent=tr('Instalá la actualización de preguntas frecuentes en Supabase.',
        'Install the FAQ update in Supabase.');
      return;
    }
    if (planning && section==='exams' && ['PGRST202','42883','22023'].includes(error.code) && !body.querySelector('.plan-form,.plan-review')) {
      screen(planner.names().exams,tool('reload',tr('Actualizar','Refresh'),()=>dashboard('exams')));
      feedback.textContent=tr('Instalá exams.sql en Supabase y actualizá esta sección.',
        'Install exams.sql in Supabase and refresh this section.');
      return;
    }
    if (planning && ['PGRST202','42883','P0001'].includes(error.code)) {
      const part=section;
      screen(planner.names()[part],tool('reload',tr('Actualizar','Refresh'),()=>dashboard(part)));
      feedback.textContent=error.code==='P0001'
        ? tr('La sección cambió. Actualizá antes de editar.','This section changed. Refresh before editing.')
        : tr('Ejecutá planner.sql en Supabase y actualizá esta sección.','Run planner.sql in Supabase and refresh this section.');
      return;
    }
    if (planning && error.code==='P1871') {
      feedback.textContent=tr('Agregá las dos materias de Contraturno antes de publicar.',
        'Add both off-shift subjects before publishing.');
      return;
    }
    if (planning && ['22023','22008','23P01'].includes(error.code)) {
      feedback.textContent=tr('Revisá las fechas, los textos y los horarios. No se guardaron los cambios.',
        'Check the dates, text and times. Changes were not saved.');
      return;
    }
    const teamError=section==='team' && role==='admin';
    if (teamError && (error.code==='P0001' || error.code==='22023')) {
      screen(tr('Equipo y roles','Team & roles'),tool('reload',tr('Actualizar','Refresh'),()=>teamDirectory()));
    }
    feedback.textContent = error.code==='empty_story'
      ? tr('Agregá un título, texto o archivo antes de guardar.','Add a title, text or file before saving.')
      : error.code==='media'
      ? tr('No se guardó la noticia. Verificá la conexión y la instalación de news-media.sql en Supabase.',
        'Story not saved. Check the connection and the news-media.sql installation in Supabase.')
      : teamError && (error.code==='P0001' || error.code==='22023')
      ? tr('Los datos de la cuenta cambiaron. Actualizá la lista antes de volver a intentarlo.',
           'Account details changed. Refresh the directory before trying again.')
      : teamError && (error.code==='PGRST202' || error.code==='42883')
      ? tr('Para gestionar roles, aplicá staff-roles.sql en Supabase y actualizá la lista.',
           'To manage roles, run staff-roles.sql in Supabase and refresh this list.')
      : error.code==='23503'
      ? tr('Hay una revisión pendiente. Resolvé el borrador vinculado antes de eliminar la noticia.',
           'An unfinished revision exists. Resolve the linked draft before deleting this story.')
      : error.code==='PGRST202' || error.code==='42883'
      ? tr('Falta la actualización de la base de datos. Aplicá delete-news.sql en Supabase.',
           'Database update required. Run delete-news.sql in Supabase.')
      : error.code==='23514'
      ? tr('Revisá los títulos y textos en ambos idiomas.','Check both titles and both texts.')
      : error.code==='P0001'
      ? tr('El registro cambió o ya no existe. Volvé a abrir el panel.','This record changed or no longer exists. Reopen the panel.')
      : accessError ? tr('Acceso denegado. Verificá tu rol.','Access denied. Check your role.')
      : tr('No se completó la operación. Revisá los datos y la conexión.','Action failed. Check your details and connection.');
  } finally {
    busy=false;
    rail.querySelectorAll("button").forEach(node=>node.disabled=false);
    disabled.forEach(node=>node.disabled=false);
  }
}
dialog.oncancel=e=>{
  if (busy || goBack || dirty) e.preventDefault();
  if (!busy && goBack) run(goBack);
};
// Use the same back action for physical Escape and a mobile dialog cancel.
dialog.addEventListener('keydown',e=>{
  if (e.key==='Escape' && (goBack || busy || dirty)) {
    e.preventDefault();
    if (!e.repeat && !busy && goBack) run(goBack);
  }
});
dialog.onclose=()=>{
  center.clear();
  profiles.clear();
  workspace.reset();
  goBack=null;
  dirty=false;
  searchText='';
  rail.replaceChildren();
  body.replaceChildren();
  feedback.textContent='';
  security.release();
  if (invitation) run(endSession);
};

function renderAccess() {
  const action=role?tr('Abrir mi panel','Open my panel'):tr('Iniciar sesión','Sign in');
  const detail=role?roleName():tr('Personal de '+siteName(),siteName()+' staff');
  for (const entry of document.querySelectorAll('.open-staff')) {
    entry.setAttribute('aria-label',action+' · '+detail);
    entry.setAttribute('aria-haspopup','dialog');
    entry.title=action+' · '+detail;
    const label=element('span');
    entry.replaceChildren(icon('account'),label);
    if (entry.classList.contains('top-entry')) {
      label.textContent=role?tr('Mi panel','My panel'):tr('Ingresar','Sign in');
    } else {
      label.append(element('b',action),element('small',detail));
      entry.append(icon('arrow'));
    }
  }
  if (!role) close.setAttribute('aria-label',tr('Cerrar','Close'));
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

async function published(archive=false) {
  async function request(columns) {
    const q=supabase.from('publications').select(columns).eq('kind','news').order('published_at',{ascending:false});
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
function clearAccount() {
  center.clear();
  profiles.clear();
  workspace.reset();
  draftFilter='all';
  lastSavedDraft=null;
  media.clearPhotos();
  role=null;
  identity='';
  searchText='';
  invitation=false;
  section='home';
  screen(access());
  renderAccess();
}
async function endSession() {
  clearAccount();
  try { await supabase.auth.signOut({scope:'local'}); }
  finally {
    device.forget();
    renderFeed();
    signIn();
  }
}
function sessionEnded() {
  if (!role && !invitation) return;
  clearAccount();
  signIn();
  feedback.textContent=tr('La sesión terminó. Volvé a ingresar.','Session ended. Sign in again.');
}
device.onExternalLogout(sessionEnded);
supabase.auth.onAuthStateChange(event=>{
  // BroadcastChannel also reports unrelated temporary logins in other tabs.
  if (event==='SIGNED_OUT' && !device.present) sessionEnded();
});

const rememberText=()=>tr('Mantener la sesión iniciada','Keep me signed in');
function storageHint() {
  if (!['https:','http:'].includes(location.protocol)) {
    return tr('Abriste un archivo local. Para guardar la sesión, entrá al sitio por HTTPS.',
      'You opened a local file. Open the HTTPS site to stay signed in.');
  }
  if (!window.isSecureContext) return tr('Abrí el sitio por HTTPS para guardar la sesión.',
    'Open the site over HTTPS to stay signed in.');
  return tr('El navegador bloquea el almacenamiento. Permití guardar datos para este sitio.',
    'Browser storage is unavailable. Allow this site to store data.');
}
function rememberOption(form) {
  const checkbox=element('input');
  checkbox.type='checkbox';
  checkbox.name='remember';
  checkbox.checked=device.available;
  checkbox.disabled=!device.available;
  const wrap=element('label','','remember-device');
  const copy=element('span',rememberText());
  copy.append(element('small',device.available?tr('Desmarcá esta opción en equipos compartidos.',
    'Uncheck on shared devices.'):storageHint()));
  wrap.append(checkbox,copy);
  form.append(wrap);
  return checkbox;
}

async function checkRole(remember) {
  const next=await result(supabase.rpc('my_staff_role'));
  if (!['editor','admin'].includes(next)) {
    await endSession();
    feedback.textContent=tr('La administración debe asignarte un rol.','An administrator must assign your role.');
    return;
  }
  const {session}=await result(supabase.auth.getSession());
  if (!session) return endSession();
  identity=session.user.email || '';
  role=next;
  const temporary=remember && !device.remember();
  renderAccess();
  await enterDesk(next);
  if (temporary) feedback.textContent=tr('No se pudo guardar la sesión. Solo estará activa en esta pestaña.',
    'Could not save sign-in. This session is only active in this tab.');
}

// Restore only the profile shortcut. Do not open the desk or fetch private
// lists automatically, even if the visitor follows a deep link to a story.
let restoring;
async function restoreAccount() {
  try {
    const {session}=await result(supabase.auth.getSession());
    if (!session) { device.forget(); return; }
    const {user}=await result(supabase.auth.getUser());
    const next=await result(supabase.rpc('my_staff_role'));
    if (!device.remembered || !device.present) return;
    if (!user || !['admin','editor'].includes(next)) return endSession();
    identity=user.email || '';
    role=next;
    renderAccess();
  } catch (error) {
    if ([401,403,404].includes(error.status) || error.code==='42501' || error.code==='session_not_found') {
      await endSession();
    } else if (device.remembered) {
      // Retain a valid session during a temporary network failure.
      throw error;
    }
  }
}
function resume() {
  if (!restoring) restoring=restoreAccount().finally(()=>{restoring=null});
  return restoring;
}
async function enterDesk(verifiedRole) {
  const current=verifiedRole || await result(supabase.rpc('my_staff_role'));
  if (!['editor','admin'].includes(current)) return endSession();
  await profiles.load();
  if (!role) return;
  profiles.applyLanguage();
  await dashboard(profiles.start,current);
}
async function openDesk() {
  if (!role && device.remembered) {
    screen(access(),element('p',tr('Verificando la sesión…','Checking your session…')));
    try { await resume(); }
    catch {
      screen(access(),element('p',tr('No se pudo verificar la sesión. Revisá tu conexión.',
        'Could not verify your session. Check your connection.')),
        group(button(tr('Reintentar','Retry'),openDesk,'btn primary'),
          button(tr('Cerrar sesión','Sign out'),endSession)));
      return;
    }
  }
  if (role) await enterDesk();
  else signIn();
}
// Accept the standard Supabase invitation without navigating to its redirect.
// Never fetch the pasted URL, log it, or forward its other query parameters.
function inviteParams(value) {
  let url;
  try { url=new URL(value); } catch { return null; }
  const tokens=url.searchParams.getAll('token');
  const types=url.searchParams.getAll('type');
  if (url.origin!==projectUrl || url.username || url.password || url.hash ||
      url.pathname!=='/auth/v1/verify' || types.length!==1 || types[0]!=='invite' ||
      tokens.length!==1 || !/^[a-zA-Z0-9_-]{16,256}$/.test(tokens[0])) return null;
  return {type:'invite',token_hash:tokens[0]};
}

function signIn(mode='password') {
  const link=mode==='link';
  const code=mode==='code';
  const form=element('form');
  const email=field(form,'email',tr('Correo electrónico','Email'),'email');
  email.autocomplete='email';
  const label=link ? tr('Enlace de invitación','Invitation link')
    : code ? tr('Código de invitación','Invitation code') : tr('Contraseña','Password');
  const secret=field(form,'secret',label,code?'text':'password');
  secret.autocomplete=link?'off':code?'one-time-code':'current-password';
  if (code) secret.inputMode='numeric';
  if (mode==='password') {
    security.reveal(secret);
    form.append(button(security.forgotLabel(),()=>security.forgot(email.value.trim()),'text-link forgot-password'));
  }
  const remember=mode==='password'?rememberOption(form):null;
  const inviteButton=button(tr('Tengo una invitación','I have an invitation'),()=>signIn('link'));
  const codeButton=button(tr('Tengo un código','I have a code'),()=>signIn('code'));
  const loginButton=button(access(),()=>signIn());
  const actions=link ? [codeButton,loginButton] : code ? [inviteButton,loginButton] : [inviteButton,codeButton];
  const caption=link ? tr('Verificar enlace','Verify link') : code ? tr('Verificar código','Verify code') : tr('Ingresar','Sign in');
  submit(form,caption,async()=>{
    const address=email.value.trim();
    if (link || code) {
      const params=link ? inviteParams(secret.value.trim()) : {type:'invite',email:address,token:secret.value.trim()};
      secret.value='';
      if (!params) {
        feedback.textContent=tr('Copiá el enlace original de invitación de este proyecto de Supabase.',
          'Copy the original invitation link for this Supabase project.');
        return;
      }
      const {data,error}=await supabase.auth.verifyOtp(params);
      if (error || !data?.session || !data.user?.email) {
        feedback.textContent=tr('No se pudo verificar la invitación. Revisá la conexión y si la invitación sigue vigente.',
          'Could not verify the invitation. Check your connection and whether the invitation is still valid.');
        return;
      }
      if (data.user.email.toLowerCase()!==address.toLowerCase()) {
        await endSession();
        feedback.textContent=tr('El correo no coincide. Solicitalo de nuevo a la administración.',
          'The email does not match. Ask your administrator for a new invitation.');
        return;
      }
      invitation=true;
      choosePassword(data.user.email);
    } else {
      await result(supabase.auth.signInWithPassword({email:address,password:secret.value}));
      await checkRole(remember.checked);
    }
  },...actions);
  const hint=link ? tr('En tu correo, mantené presionado “Accept invitation” y copiá el enlace sin abrirlo. Pegalo acá. No lo compartas.',
    'In your email, press and hold “Accept invitation” and copy the link without opening it. Paste it here. Keep it private.')
    : code ? tr('Usá el código que recibiste por correo.','Use the code in your invitation email.')
    : tr('Solo para personal invitado.','For invited staff only.');
  screen(link||code ? tr('Aceptar invitación','Accept invitation') : access(),element('p',hint),form,element('small',panelVersion,'panel-version'));
}
function choosePassword(email) {
  const form=element('form');
  const account=field(form,'email',tr('Cuenta invitada','Invited account'),'email',email);
  account.readOnly=true;
  account.autocomplete='username';
  const read=security.passwordPair(form);
  const remember=rememberOption(form);
  submit(form,tr('Guardar contraseña','Save password'),async()=>{
    const password=read();
    if (!password) return;
    await result(supabase.auth.updateUser({password}));
    invitation=false;
    await checkRole(remember.checked);
  });
  screen(tr('Activá tu cuenta','Activate your account'),form);
}

function edit(draft=null,original=null) {
  const form=element('form','','story-form');
  const source=draft || original;
  const archived=Boolean(original?.archived_at || draft?.parent?.archived_at);
  const fields={};
  const counts={};
  const state=element('div','','draft-state');
  const saved=element('span','','save-state');
  saved.setAttribute('role','status');
  let savedText=draft?tr('Borrador guardado','Draft saved'):original?tr('Sin cambios','No changes'):tr('Nuevo borrador','New draft');
  const quickSave=tool('draft',tr('Guardar y seguir','Save and continue'),saveHere,'save-here');
  quickSave.setAttribute('aria-keyshortcuts','Control+S Meta+S');
  state.append(saved,quickSave);
  form.append(state);
  form.addEventListener('keydown',event=>{
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='s') {
      event.preventDefault();
      if (!event.repeat) run(()=>saveHere(event.target));
    }
  });
  const languages=element('div','','editor-languages');
  form.append(languages);
  function selectLanguage(code) {
    form.dataset.language=code;
    for (const tab of languages.children) tab.setAttribute('aria-pressed',String(tab.lang===code));
  }
  const readContent=()=>Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,f.value.trim()]));
  function updateChecks() {
    const content=readContent();
    const missing=missingLanguages(content);
    for (const tab of languages.children) {
      const complete=!missing.includes(tab.lang);
      tab.querySelector('svg').style.visibility=complete?'visible':'hidden';
      tab.setAttribute('aria-label',tab.textContent+' · '+(complete?tr('Completo','Complete'):tr('Incompleto','Incomplete')));
    }
    for (const [key,f] of Object.entries(fields)) {
      counts[key].textContent=f.value.length+' / '+f.maxLength;
      f.setCustomValidity(f.value && !f.value.trim()?tr('Escribí algo más que espacios.','Enter more than spaces.'):'');
    }
    const message=dirty?tr('Sin guardar','Unsaved changes'):savedText;
    if (saved.textContent!==message) saved.textContent=message;
    state.dataset.dirty=String(dirty);
    const label=desk.progress(content);
    if (readiness.textContent!==label) readiness.replaceChildren(desk.status(content));
  }
  form.oninput=e=>{if (e.target.type!=='file') {dirty=true;updateChecks()}};
  form.addEventListener('mediachange',updateChecks);
  // Reveal the first missing translation before the browser focuses its field.
  form.addEventListener('invalid',()=>{
    const missing=Object.values(fields).find(field=>!field.validity.valid);
    if (missing) selectLanguage(missing.lang);
  },true);
  const back=()=>{if (canLeave()) return dashboard(section)};
  const heading=source ? tr('Editar noticia','Edit story') : tr('Nueva noticia','New story');
  const showForm=()=>{
    screen(heading,form);
    goBack=back;
  };
  let id=draft?.id;
  for (const code of ['es','en']) {
    const language=code==='es'?'Español':'English';
    const tab=button(language,()=>selectLanguage(code),'btn secondary');
    tab.append(icon('check'));
    tab.lang=code;
    languages.append(tab);
    const pane=element('fieldset');
    pane.dataset.code=code;
    pane.append(element('legend',language));
    form.append(pane);
    for (const part of ['title','body']) {
      const key=part+'_'+code;
      const header=part==='title';
      const f=field(pane,key,header?tr('Título','Title'):tr('Texto','Body'),header?'text':'textarea',source?.content[key]||'');
      f.lang=code;
      f.maxLength=header?180:20000;
      fields[key]=f;
      const count=element('small','','story-count');
      count.setAttribute('aria-hidden','true');
      f.before(count);
      counts[key]=count;
    }
  }
  const missing=draft?missingLanguages(draft.content):[];
  selectLanguage(missing.length===1?missing[0]:es()?'es':'en');
  const readiness=element('div','','story-readiness');
  readiness.setAttribute('role','status');
  form.append(readiness);
  const attachments=media.editor(form,source?.content.media);
  updateChecks();
  async function saveHere(active=quickSave) {
    const top=pageArea.scrollTop;
    saved.textContent=tr('Guardando…','Saving…');
    try {
      await save();
      savedText=tr('Guardado · ','Saved · ')+new Date().toLocaleTimeString(es()?'es-AR':'en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
      requestAnimationFrame(()=>{
        if (form.isConnected) {
          if (form.contains(active)) active.focus({preventScroll:true});
          pageArea.scrollTop=top;
        }
      });
    } finally { updateChecks(); }
  }
  async function save() {
    const content=readContent();
    if (!Object.values(content).some(Boolean) && !attachments.items.length) {
      throw {code:'empty_story'};
    }
    await attachments.save(content);
    const entry={kind:'news',content};
    if (original) Object.assign(entry,{publication_id:original.id,base_version:original.version});
    const table=supabase.from('submissions');
    const action=id ? table.update({content}).eq('id',id).eq('state','draft') : table.insert(entry);
    const row=await result(action.select('id').single());
    id=row.id;
    lastSavedDraft=id;
    draftFilter='all';
    searchText='';
    dirty=false;
    savedText=tr('Borrador guardado','Draft saved');
    updateChecks();
  }
  submit(form,archived?tr('Guardar en el archivo','Save in archive'):tr('Publicar','Publish'),async()=>{
    const prompt=archived
      ? tr('¿Guardar los cambios? La noticia seguirá archivada.','Save changes? The story will stay archived.')
      : tr('¿Publicar esta noticia para todos los visitantes?','Publish this story for all visitors?');
    if(!window.confirm(prompt)) return;
    await save();
    await result(supabase.rpc('publish_news',{draft_id:id}));
    await refresh();
    searchText='';
    await dashboard(archived?'archive':'news');
    feedback.textContent=archived?tr('Cambios guardados en el archivo.','Changes saved in archive.'):
      tr('Noticia publicada.','Story published.');
  },button(tr('Guardar borrador','Save draft'),async()=>{
    await save();
    await dashboard('draft');
    feedback.textContent=tr('Borrador guardado.','Draft saved.');
  }),tool('eye',tr('Vista previa','Preview'),()=>{
    const changed=dirty;
    const scroll=pageArea.scrollTop;
    preview(readContent(),()=>{
      showForm();
      dirty=changed;
      pageArea.scrollTop=scroll;
    },matchMedia('(max-width:640px)').matches ? form.dataset.language : undefined,attachments.items);
    dirty=changed;
  }),button(tr('Volver','Back'),back));
  showForm();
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
const desk=newsDesk({element,icon,button,tr,titleFor,edit,dashboard});
const isDraft = row => row.version===undefined;
const sectionOf = row => isDraft(row)?'draft':row.archived_at?'archive':'news';

function recordStamp(row) {
  if (isDraft(row)) {
    const mark=element('span','','stamp');
    mark.append(icon('draft'));
    return mark;
  } else {
    const date=new Date(row.published_at);
    const stamp=element('time','','stamp');
    const format=part=>date.toLocaleDateString(es()?'es-AR':'en-GB',
      {timeZone:'America/Argentina/Cordoba',...part});
    stamp.dateTime=row.published_at;
    stamp.title=format({dateStyle:'medium'});
    stamp.append(element('b',format({day:'2-digit'})),element('span',format({month:'short'}).replace('.','')));
    return stamp;
  }
}
function recordSummary(row) {
  const summary=element('div','','summary');
  summary.append(recordStamp(row));
  const copy=element('div');
  if (row.publication_id) copy.append(element('small',tr('Revisión','Revision')+(row.parent?' · '+titleFor(row.parent):'')));
  copy.append(element('h3',titleFor(row)));
  const snippet=localized(row,'body');
  if (snippet) copy.append(element('p',String(snippet).slice(0,220)));
  summary.append(copy);
  return summary;
}


function confirmDelete(row,back) {
  const draft=isDraft(row);
  const cancel=button(tr('Cancelar','Cancel'),back,'btn secondary');
  const remove=tool('remove',tr('Eliminar definitivamente','Delete permanently'),async()=>{
    if (draft) {
      await result(supabase.rpc('delete_news_draft',{draft_id:row.id,expected_content:row.content}));
    } else {
      await result(supabase.rpc('delete_news',{news_id:row.id,expected_version:row.version}));
    }
    // Replace the confirmation immediately after success, even if reloading fails.
    screen(tr('Registro eliminado','Record deleted'));
    if (!draft) await refresh();
    await dashboard(sectionOf(row));
    feedback.textContent=draft?tr('Borrador eliminado.','Draft deleted.'):tr('Noticia eliminada.','Story deleted.');
  },'btn primary');
  const warning=draft
    ? tr('Se eliminará este borrador para siempre. Las noticias publicadas no cambiarán.',
         'This draft will be permanently deleted. Published stories will stay unchanged.')
    : tr('Se eliminarán la noticia y sus versiones anteriores. No se puede deshacer.',
         'This story and its previous versions will be deleted. This cannot be undone.');
  const box=element('div','','confirm-delete');
  box.append(recordSummary(row),element('p',warning));
  if(!draft && !row.archived_at) {
    box.append(element('p',tr('Para ocultarla temporalmente, cancelá y elegí «Retirar».',
      'To hide it temporarily, cancel and choose “Unpublish”.')));
  }
  box.append(group(cancel,remove));
  screen(draft?tr('¿Eliminar borrador?','Delete draft?'):tr('¿Eliminar noticia?','Delete story?'),box);
  goBack=back;
  cancel.focus({preventScroll:true});
}

function recordItem(row) {
  const draft=isDraft(row);
  const item=element('article','','record');
  const open=()=>draft ? edit(row) : role==='admin' ? edit(null,row) :
    preview(row.content,()=>dashboard(section));
  const summary=recordSummary(row);
  const heading=summary.querySelector('h3');
  if (draft) heading.after(desk.status(row.content));
  heading.replaceChildren(button(titleFor(row),open,'record-title'));
  const actions=group();
  if (draft || role==='admin') actions.append(tool('edit',tr('Editar','Edit'),open));
  actions.append(tool('eye',tr('Vista previa','Preview'),()=>preview(row.content,()=>dashboard(section))));
  if (role==='admin') {
    if (!draft) {
      const archive=!row.archived_at;
      const verb=archive?tr('Retirar','Unpublish'):tr('Restaurar','Restore');
      actions.append(tool(archive?'archive':'restore',verb,async()=>{
        if(!window.confirm(verb+' · '+titleFor(row)+'?')) return;
        await result(supabase.rpc('set_news_archived',{news_id:row.id,expected_version:row.version,archive}));
        await refresh();
        await dashboard(archive?'archive':'news');
        feedback.textContent=archive?tr('Noticia archivada.','Story archived.'):tr('Noticia restaurada.','Story restored.');
      }));
    }
    const remove=tool('remove',tr('Eliminar','Delete'),()=>{
      const scroll=pageArea.scrollTop;
      const saved=[...body.childNodes];
      confirmDelete(row,()=>{
        screen('',...saved);
        pageArea.scrollTop=scroll;
        remove.focus({preventScroll:true});
      });
    },'remove');
    actions.append(remove);
  }
  item.append(summary,actions);
  return item;
}

const sectionNames=()=>({
  settings:tr('Configuración','Settings'), content:tr('Contenido','Content'), academic:tr('Académico','Academic'),
  home:tr('Inicio','Home'), news:tr('Noticias','News'), draft:tr('Borradores','Drafts'),
  archive:tr('Archivo','Archive'), ...planner.names(), ...schoolInfo.names(), team:tr('Equipo','Team'), account:tr('Cuenta','Account')
});
function navigation() {
  const school=element('div','','rail-school');
  const name=element('div');
  name.append(element('b',siteName()),element('span',document.querySelector('header .brand div>span').textContent));
  school.append(element('span','','crest'),name);
  const menu=element('div','','rail-menu');
  menu.setAttribute('role','navigation');
  menu.setAttribute('aria-label',roleName());
  const admin=role==='admin';
  const tabs=admin?['home','content','academic','team','account']:['home','news','draft','account'];
  const current=admin && ['calendar','schedule','exams','agenda'].includes(section)?'academic':
    admin && ['news','draft','archive','avisos','faq','about','contact','pending'].includes(section)?'content':section;
  for (const key of tabs) {
    const name=sectionNames()[key];
    const item=tool(key,name,()=>{
      if (!canLeave()) return;
      searchText='';
      return dashboard(key);
    });
    // screen() may rebuild the rail while the previous request is still pending.
    item.disabled=busy;
    item.dataset.section=key;
    if (key===current) item.setAttribute('aria-current','page');
    menu.append(item);
  }
  rail.replaceChildren(school,menu,element('small',tr('Prototipo no oficial','Unofficial prototype'),'rail-note'));
}

// The directory is fetched only inside Equipo. Keep it out of the public feed and storage.
function roleLabel(value) {
  if (value==='admin') return tr('Administración','Administrator');
  if (value==='editor') return tr('Personal','Staff');
  return tr('Sin rol','No role');
}
function roleHelp(value) {
  if (value==='admin') return tr('Puede gestionar roles y editar, publicar, archivar o eliminar noticias.',
    'Can manage roles and edit, publish, archive or delete news.');
  if (value==='editor') return tr('Puede crear borradores propios y publicar noticias nuevas.',
    'Can write their own drafts and publish new stories.');
  return tr('Pierde el acceso al panel. Se conservan la cuenta, los borradores y las noticias.',
    'Loses panel access. The account, drafts and stories are kept.');
}
function personSummary(person) {
  const summary=element('div','','team-person');
  const label=element('div');
  label.append(element('h3',person.email));
  const status=person.is_self?tr('Tu cuenta','Your account'):!person.confirmed?
    tr('Invitación pendiente','Invitation pending'):tr('Correo confirmado','Email confirmed');
  label.append(element('small',status));
  const initial=element('span',person.email.slice(0,1).toUpperCase(),'initial');
  initial.setAttribute('aria-hidden','true');
  summary.append(initial,label);
  return summary;
}

function chooseRole(person,back) {
  const panel=element('div','','role-sheet');
  panel.append(tool('back',tr('Equipo','Team'),back,'back-link'),personSummary(person));
  const current=person.assigned_role;
  panel.append(element('p',tr('Rol actual · ','Current role · ')+roleLabel(current),'current-role'));
  if (!person.confirmed) panel.append(element('p',tr(
    'El acceso se activa cuando la persona confirma su correo.',
    'Access starts when the person confirms their email.'),'team-note'));
  for (const value of ['editor','admin',null]) {
    if (value===current) continue;
    const label=value?roleLabel(value):tr('Quitar acceso','Revoke access');
    const choice=button('',()=>confirmRole(person,value,back),'role-choice');
    choice.dataset.role=value || 'none';
    const info=element('span');
    info.append(element('b',label),element('small',roleHelp(value)));
    choice.append(icon(value==='admin'?'shield':value?'edit':'lock'),info,icon('arrow'));
    panel.append(choice);
  }
  screen(current?tr('Cambiar rol','Change role'):tr('Asignar rol','Assign role'),panel);
  goBack=back;
}

function confirmRole(person,next,back) {
  const cancel=()=>chooseRole(person,back);
  const panel=element('div','','role-sheet');
  const change=element('div','','role-change');
  change.append(element('b',roleLabel(person.assigned_role)),icon('arrow'),element('b',roleLabel(next)));
  panel.append(personSummary(person),change,element('p',roleHelp(next)));
  if (next && !person.confirmed) panel.append(element('p',tr(
    'El permiso quedará pendiente hasta que confirme su correo.',
    'Permission will stay pending until the email is confirmed.'),'team-note'));
  const confirm=button(next ? tr('Confirmar cambio','Confirm change') : tr('Quitar acceso','Revoke access'),async()=>{
    await result(supabase.rpc('change_staff_role',{
      account_id:person.account_id, expected_email:person.email,
      expected_role:person.assigned_role, new_role:next
    }));
    const message=next ? roleLabel(next)+' · '+person.email : tr('Acceso retirado · ','Access revoked · ')+person.email;
    await teamDirectory(message);
  },'btn primary');
  const stop=button(tr('Cancelar','Cancel'),cancel,'btn secondary');
  panel.append(group(stop,confirm));
  screen(next?tr('¿Confirmás el cambio?','Confirm role change?'):tr('¿Quitar acceso?','Revoke access?'),panel);
  goBack=cancel;
  stop.focus({preventScroll:true});
}

function inviteStaff(members) {
  const form=element('form','','role-sheet invite-form');
  const address=field(form,'inviteEmail',tr('Correo electrónico','Email'),'email');
  address.placeholder=tr('nombre@ejemplo.org','name@example.org');
  address.maxLength=254;
  address.autocomplete='off';
  address.autocapitalize='none';
  address.spellcheck=false;
  const options=element('fieldset');
  options.append(element('legend',tr('Rol en el portal','Portal role')));
  for (const value of ['editor','admin']) {
    const label=element('label','','invite-option');
    const radio=element('input');
    radio.type='radio';
    radio.name='inviteRole';
    radio.value=value;
    radio.checked=value==='editor';
    const info=element('span');
    info.append(element('b',roleLabel(value)),element('small',roleHelp(value)));
    label.append(radio,info);
    options.append(label);
  }
  const back=()=>teamDirectory();
  const show=()=>{
    screen(tr('Invitar al equipo','Invite a team member'),form);
    goBack=back;
  };
  form.append(options);
  submit(form,tr('Revisar invitación','Review invitation'),()=>{
    const email=address.value.trim().toLowerCase();
    if (members.some(person=>person.email.toLowerCase()===email)) {
      feedback.textContent=tr('Este correo ya figura en Equipo. Revisá su rol allí.',
        'This address is already in Team. Review the role there.');
      return;
    }
    const next=options.querySelector('input:checked').value;
    const confirm=element('div','','role-sheet invite-review');
    const recipient=element('div','','team-person');
    const info=element('div');
    info.append(element('h3',email),element('small',roleLabel(next)));
    recipient.append(icon('mail'),info);
    const cancel=button(tr('Volver','Back'),show,'btn secondary');
    const send=button(tr('Enviar invitación','Send invitation'),()=>sendInvitation(email,next),'btn primary');
    confirm.append(recipient,element('p',roleHelp(next)),element('p',tr(
      'Se enviará un enlace personal a este correo. El acceso se activa al confirmar la dirección.',
      'A personal link will be emailed to this address. Access starts after email confirmation.'),'team-note'),group(cancel,send));
    screen(tr('¿Enviar invitación?','Send invitation?'),confirm);
    goBack=show;
    cancel.focus({preventScroll:true});
  },button(tr('Cancelar','Cancel'),back));
  show();
}

async function sendInvitation(email,next) {
  feedback.textContent=tr('Enviando invitación…','Sending invitation…');
  pageArea.scrollTop=0;
  const {data,error}=await supabase.functions.invoke('invite-staff',{
    body:{email,role:next},timeout:85000
  });
  const response=error?.context;
  const problem=response instanceof Response ? await response.json().catch(()=>null) : null;
  const status=error ? problem?.status || ({401:'unauthorized',403:'forbidden',404:'missing',429:'limited'})[response?.status] : data?.status;
  if (status==='unauthorized' || status==='forbidden') throw {code:'42501'};
  if (status==='sent' || status==='role_pending') {
    const message=status==='sent'
      ? tr('Invitación enviada','Invitation sent')+' · '+email+' · '+roleLabel(next)
      : email+' · '+tr('Supabase aceptó la invitación. Revisá el rol en Equipo y asignalo si falta. No vuelvas a enviar el correo.',
        'Supabase accepted the invitation. Check Team and assign the role if missing. Do not resend.');
    return teamDirectory(message);
  }
  const reasons={
    exists:tr('La cuenta ya existe o hay una invitación en curso. Revisá Equipo antes de continuar.',
      'The account exists or an invitation is in progress. Check Team before continuing.'),
    missing:tr('Falta instalar la función invite-staff en Supabase.',
      'Install the invite-staff function in Supabase first.'),
    invalid:tr('Revisá la dirección de correo y el rol.','Check the email address and role.'),
    limited:tr('Se alcanzó el límite de correos. Esperá antes de volver a intentar.',
      'The email limit was reached. Wait before trying again.'),
    smtp:tr('El correo integrado de Supabase no admite este destino. Configurá un SMTP propio para invitar a otras personas.',
      'Supabase’s built-in mail service cannot send to this address. Set up custom SMTP for external recipients.'),
    config:tr('Revisá la configuración de invite-staff en Supabase.',
      'Check the invite-staff configuration in Supabase.'),
    unavailable:tr('No se pudo verificar el acceso. Revisá la conexión con Supabase.',
      'Could not verify access. Check the connection to Supabase.')
  };
  const back=()=>dashboard('team');
  const notice=element('div','','role-sheet');
  notice.append(element('p',email),element('p',reasons[status] || tr(
    'No pudimos confirmar el envío. Revisá Equipo y la bandeja de entrada antes de repetirlo.',
    'Delivery is uncertain. Check Team and the inbox before trying again.'),'team-note'),
    tool('back',tr('Volver a Equipo','Back to Team'),back));
  screen(tr('Revisá la invitación','Check invitation'),notice);
  goBack=back;
}

async function teamDirectory(message='') {
  const heading=element('div','','list-heading');
  const again=tool('reload',tr('Actualizar','Refresh'),()=>teamDirectory());
  heading.append(element('h2',tr('Equipo y roles','Team & roles')),again);
  const team=element('div','','team');
  const people=element('div',tr('Cargando…','Loading…'),'people');
  team.append(heading,people);
  screen('',team);
  const members=await result(supabase.rpc('list_staff_accounts')).catch(error=>{
    people.textContent=message;
    throw error;
  });
  const search=element('label','','desk-search');
  const input=element('input');
  input.type='search';
  input.autocomplete='off';
  input.placeholder=tr('Buscar por correo','Search by email');
  input.setAttribute('aria-label',input.placeholder);
  search.append(icon('search'),input);
  const filters=element('div','','team-filters');
  filters.setAttribute('role','group');
  filters.setAttribute('aria-label',tr('Filtrar por rol','Filter by role'));
  let filter='all';
  function draw() {
    const query=input.value.trim().toLowerCase();
    people.replaceChildren();
    for (const person of members) {
      if (filter!=='all' && filter!==person.assigned_role) continue;
      if (!person.email.toLowerCase().includes(query)) continue;
      const row=element('div','','team-row');
      const badge=element('span',roleLabel(person.assigned_role),'role-badge');
      badge.dataset.role=person.assigned_role || 'none';
      row.append(personSummary(person),badge);
      if (!person.is_self) {
        const change=tool('edit',person.assigned_role?tr('Cambiar rol','Change role'):tr('Asignar rol','Assign role'),()=>{
          const scroll=pageArea.scrollTop;
          chooseRole(person,()=>{
            screen('',team);
            pageArea.scrollTop=scroll;
            change.focus({preventScroll:true});
          });
        },'role-action');
        change.setAttribute('aria-label',change.textContent+' · '+person.email);
        row.append(change);
      } else {
        const own=element('span','','self-role');
        own.append(icon('lock'),tr('Tu rol está protegido','Your role is protected'));
        row.append(own);
      }
      people.append(row);
    }
    if (!people.children.length) people.append(element('p',tr('Sin coincidencias.','No matches.'),'desk-empty'));
  }
  for (const key of ['all','admin','editor',null]) {
    const label=key==='all'?tr('Todos','All'):roleLabel(key);
    const count=members.filter(p=>key==='all' || p.assigned_role===key).length;
    const tab=button(label+' · '+count,()=>{
      filter=key;
      for (const item of filters.children) item.setAttribute('aria-pressed',String(item===tab));
      draw();
    },'role-filter');
    tab.setAttribute('aria-pressed',String(filter===key));
    filters.append(tab);
  }
  input.oninput=draw;
  const invite=tool('add',tr('Invitar al equipo','Invite a team member'),()=>inviteStaff(members),'btn primary invite-start');
  team.replaceChildren(heading,invite,search,filters,people);
  draw();
  feedback.textContent=message;
}

function sessionSetting() {
  const box=element('div','','session-setting');
  const status=element('p','','session-note');
  status.id='session-status';
  status.setAttribute('role','status');
  const toggle=button('',async()=>{
    if (!device.available) return;
    const enable=!device.remembered;
    if (enable) {
      const {user}=await result(supabase.auth.getUser());
      const current=await result(supabase.rpc('my_staff_role'));
      if (!user || user.email!==identity || !['admin','editor'].includes(current)) return endSession();
      if (role!==current) {role=current;renderAccess();navigation();}
    }
    const ok=enable?device.remember():device.useTabOnly();
    update();
    if (!ok) feedback.textContent=tr('No se pudo cambiar la opción. Revisá los permisos del navegador.',
      'Could not change this setting. Check browser permissions.');
  },'session-switch');
  toggle.setAttribute('role','switch');
  toggle.setAttribute('aria-describedby',status.id);
  toggle.append(icon('lock'),element('span',rememberText()),element('i'));
  const update=()=>{
    toggle.setAttribute('aria-checked',String(device.remembered));
    toggle.setAttribute('aria-disabled',String(!device.available));
    toggle.disabled=!device.available;
    status.textContent=!device.available?storageHint():device.remembered?
      tr('Sesión guardada en este navegador. Desactivá esta opción en equipos compartidos.',
         'Signed in on this browser. Turn this off on shared devices.'):
      tr('Sesión solo en esta pestaña. Al recargar, tendrás que volver a ingresar.',
         'Signed in for this tab only. Sign in again after reloading.');
  };
  update();
  box.append(toggle,status);
  return box;
}

function account() {
  const profile=profiles.header(identity,roleName(),role==='admin');
  const settings=element('div','','account-options');
  const change=button(es()?'English':'Español',()=>{
    document.querySelector('#langBtn').click();
    account();
  },'btn secondary');
  settings.append(element('p',tr('Idioma del portal','Portal language')),change);
  const links=[];
  if(role==='admin'){
    const link=tool('gear',sectionNames().settings,center.open,'settings-link');
    link.append(icon('next'));
    links.push(link);
  }
  screen(sectionNames().account,profile,...links,sessionSetting(),security.settings(identity,role==='admin'),settings,
    tool('logout',tr('Cerrar sesión','Sign out'),endSession,'btn primary'),element('small',panelVersion,'panel-version'));
}

// A local proof only. No draft write and no request to the public feed.
function preview(content,back,language=es()?'es':'en',attachments=null) {
  const picker=element('div','','proof-tabs');
  const article=element('article','','proof');
  const title=element('h3');
  const text=element('p');
  article.append(title);
  media.preview(article,content,attachments);
  article.insertBefore(text,article.querySelector('.story-documents'));
  function choose(code) {
    article.lang=code;
    for (const item of picker.children) item.setAttribute('aria-pressed',String(item.lang===code));
    title.textContent=content['title_'+code] || tr('Sin título','Untitled');
    text.textContent=content['body_'+code] || tr('Falta el texto en este idioma.','No text in this language yet.');
  }
  for (const [code,label] of [['es','Español'],['en','English']]) {
    const tab=button(label,()=>choose(code),'btn secondary');
    tab.lang=code;
    picker.append(tab);
  }
  choose(language);
  screen(tr('Vista previa','Preview'),tool('back',tr('Volver','Back'),back,'back-link'),picker,article);
  goBack=back;
}

const newStory=()=>tool('add',tr('Nueva noticia','New story'),()=>edit(),'btn primary');
function overview(groups,snapshot) {
  const now=new Date();
  const zone={timeZone:'America/Argentina/Cordoba'};
  const hour=Number(now.toLocaleTimeString('en-GB',{...zone,hour:'2-digit',hourCycle:'h23'}));
  const greeting=hour<6 || hour>=20 ? tr('¡Buenas noches!','Good evening!') :
    hour<12 ? tr('¡Buen día!','Good morning!') : tr('¡Buenas tardes!','Good afternoon!');
  const date=now.toLocaleDateString(es()?'es-AR':'en-GB',{...zone,weekday:'long',day:'numeric',month:'long'});
  const notebook=element('div','','planner notebook');
  const rings=element('div','','rings');
  for (let i=0;i<5;i++) rings.append(element('i'));
  const today=element('div','','today');
  today.append(icon('calendar'),date[0].toUpperCase()+date.slice(1));
  const drawing=document.querySelector('#paper-flight').content.cloneNode(true);
  notebook.append(rings,element('span','','bookmark'),drawing,today,element('h2',profiles.greeting(greeting)));
  if (role==='admin') return workspace.home(groups,notebook,snapshot);
  const actions=element('div','','publish-actions');
  actions.append(newStory());
  notebook.append(actions);
  const columns=element('div','','overview-lists editor-home');
  columns.append(desk.queue(groups.draft.rows,draftFilter,key=>{draftFilter=key}));
  const news=groups.news;
  const block=element('section');
  const heading=element('div','','list-heading');
  const more=button(tr('Ver todo','View all')+' ('+news.rows.length+')',()=>dashboard('news'));
  more.append(icon('arrow'));
  more.setAttribute('aria-label',more.textContent+' · '+news.name);
  heading.append(element('h2',tr('Últimas noticias','Latest news')),more);
  block.append(heading);
  for (const row of news.rows.slice(0,3)) {
    const link=button('',()=>preview(row.content,()=>dashboard('home')),'jump');
    const copy=element('span');
    copy.append(element('span',titleFor(row),'jump-title'),
      element('span',String(localized(row,'body')||'').slice(0,160),'jump-text'));
    link.append(recordStamp(row),copy,icon('arrow'));
    block.append(link);
  }
  if (!news.rows.length) block.append(element('p',news.empty,'empty-line'));
  columns.append(block);
  const note=element('small',tr('Prototipo no oficial','Unofficial prototype'),'mobile-note');
  return [notebook,columns,note];
}

function listing(group) {
  const list=element('div','','desk');
  const heading=element('div','','list-heading');
  heading.append(element('h2',group.name+' · '+group.rows.length));
  if (section!=='archive') heading.append(newStory());
  const search=element('label','','desk-search');
  const input=element('input');
  input.type='search';
  input.placeholder=tr('Buscar por título o texto','Search titles or text');
  input.setAttribute('aria-label',input.placeholder);
  input.value=searchText;
  search.append(icon('search'),input);
  const items=element('div','','records');
  const normalize=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function draw() {
    searchText=input.value;
    const query=normalize(searchText.trim());
    const rows=group.rows.filter(row=>(section!=='draft' || desk.matches(row,draftFilter)) && (!query ||
      Object.values(row.content).some(value=>normalize(String(value)).includes(query))));
    items.replaceChildren(...rows.map(recordItem));
    if (!rows.length) {
      const empty=element('div','','desk-empty');
      empty.append(icon(query?'search':section),element('p',query ?
        tr('No hay coincidencias.','No matching stories.') : group.empty));
      if (query || (section==='draft' && draftFilter!=='all')) {
        empty.querySelector('p').textContent=tr('No hay coincidencias.','No matching stories.');
        empty.append(button(tr('Limpiar filtros','Clear filters'),()=>{
          input.value='';
          draftFilter='all';
          list.querySelectorAll('.draft-filter').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.filter==='all')));
          draw();
        }));
      }
      items.append(empty);
    }
  }
  input.oninput=draw;
  list.append(heading);
  if (role==='admin') {
    const tabs=element('div','','news-tabs');
    for (const key of ['news','draft','archive']) {
      const tab=button(key==='news'?tr('Publicadas','Published'):sectionNames()[key],()=>dashboard(key),'news-tab');
      tab.dataset.news=key;
      if (key===section) tab.setAttribute('aria-current','page');
      tabs.append(tab);
    }
    list.append(tabs);
  }
  if (group.rows.length) {
    list.append(search);
    if (section==='draft') list.append(desk.filters(group.rows,draftFilter,key=>{draftFilter=key;draw()}));
  }
  list.append(items);
  draw();
  return list;
}

async function dashboard(next='home',verifiedRole=null,intent=false) {
  // Remove the previous view while rechecking permissions on navigation.
  const list=element('div',tr('Cargando…','Loading…'),'workspace');
  body.replaceChildren(list);
  const retry=error=>{
    list.replaceChildren(tool('reload',tr('Reintentar','Retry'),()=>dashboard(next)));
    throw error;
  };
  const current=verifiedRole || await result(supabase.rpc('my_staff_role')).catch(retry);
  if (!['admin','editor'].includes(current)) {
    await endSession();
    feedback.textContent=tr('Ya no tenés acceso al panel.','You no longer have panel access.');
    return;
  }
  if (role!==current) { workspace.reset(); role=current; renderAccess(); }
  if (['calendar','schedule','exams','faq','about','contact','avisos'].includes(next)) workspace.reset();
  const admin=role==='admin';
  if (!admin && !['home','news','draft','account','find'].includes(next)) next='home';
  if (section!==next) searchText='';
  if (section!==next && !(section==='home' && next==='draft')) draftFilter='all';
  section=next;
  if (['calendar','schedule','exams','faq'].includes(section)) return planner.open(section,intent);
  if (['about','contact'].includes(section)) return schoolInfo.open(section);
  if (section==='avisos') return board.open(intent);
  if (section==='team') return teamDirectory();
  if (section==='account') return account();
  if (['academic','content'].includes(section)) return screen('',workspace.hub(section));
  if (section==='agenda') return screen('',workspace.agenda());
  screen('',list);
  const [drafts,all,snapshot]=await Promise.all([
    result(supabase.from('submissions').select('id,content,publication_id').eq('kind','news').eq('state','draft')),
    result(published(admin)),
    admin && ['home','pending','find'].includes(section)?workspace.load():null
  ]).catch(retry);
  if (!list.isConnected || current!==role) return;
  const recent=drafts.findIndex(row=>row.id===lastSavedDraft);
  if (recent>0) drafts.unshift(...drafts.splice(recent,1));
  const parents=new Map(all.map(row=>[row.id,row]));
  for (const draft of drafts) draft.parent=parents.get(draft.publication_id);
  const groups={
    news:{name:tr('Publicadas','Published'),rows:all.filter(r=>!r.archived_at),empty:tr('No hay noticias publicadas.','No published stories.')},
    draft:{name:tr('Borradores','Drafts'),rows:drafts,empty:tr('No hay borradores.','No drafts.')},
    archive:{name:tr('Archivo','Archive'),rows:all.filter(r=>r.archived_at),empty:tr('El archivo está vacío.','The archive is empty.')}
  };
  if (section==='home') list.replaceChildren(...overview(groups,snapshot));
  else if (['pending','find'].includes(section)) list.replaceChildren(workspace.directory(section,groups,snapshot));
  else list.replaceChildren(listing(groups[section]));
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

document.querySelectorAll('.open-staff').forEach(btn=>btn.onclick=()=>run(async()=>{
  if (document.querySelector('#nav').classList.contains('open')) document.querySelector('#menuBtn').click();
  dialog.showModal();
  await openDesk();
}));
const security=accountSecurity({projectUrl,client,main:supabase,device,tr,element,icon,tool,button,screen,
  field,submit,feedback,signIn,account,endSession,backTo:fn=>{goBack=fn}});
homePage({element,icon,tr});
const course=myCourse({element,icon,tr,projectUrl});
document.body.classList.add('site-pending');
const site=publicSite({element,tr});
const center=schoolSettings({element,icons,tr,account,feedback,canLeave,
  rpc:args=>result(supabase.rpc('manage_school_settings',args)),
  active:()=>role==='admin'&&dialog.open&&section==='account',changed:v=>{dirty=v},
  summary:key=>{
    const sources={news:articles,calendar:publicPlanner.events,schedule:publicPlanner.lessons,
      faq:faq.published,exams:exams.published,avisos:board.active};
    return (sources[key]||[]).slice(0,3).map(row=>{
      const text=(row.content||row)['title_'+tr('es','en')];
      const when=key==='schedule'?groupLabel(row.group)+' · '+label('days')[row.day]:row.date;
      return [when,row.time,text].filter(Boolean).join(' · ');
    });
  },
  denied:sessionEnded,published:live=>{
    site.apply(live);
    workspace.reset();
    renderFeed();
    loadPublic();
  }
});
const app=__IPEM_APP__?createApp({projectUrl,element,icon,tr}):null;
let finder;
const refreshSearch=()=>finder?.refresh();
const exams=examBoard({element,icon,tr,course});
const publicPlanner=publicPlan({site,faq,refreshSearch,course,exams,element,icon,tr,supabase,app});
const planner=planAdmin({element,icon,tr,button,tool,screen,field,submit,feedback,canLeave,dashboard,
  changed:value=>{dirty=value},backTo:fn=>{goBack=fn},
  rpc:args=>result(supabase.rpc('manage_school_plan',args)),apply:publicPlanner.apply});
const board=notices({refreshSearch,course,element,icon,tr,supabase,media,tool,screen,field,submit,feedback,canLeave,dashboard,
  changed:value=>{dirty=value},backTo:fn=>{goBack=fn},
  rpc:args=>result(supabase.rpc('manage_school_notice',args))});
const schoolInfo=schoolPages({element,icon,tool,tr,screen,field,submit,media,feedback,dashboard,canLeave,supabase,
  changed:value=>{dirty=value},backTo:fn=>{goBack=fn},
  rpc:args=>result(supabase.rpc('manage_school_page',args))});
course.listen(()=>{board.render();exams.follow()});
const reader=storyReader({element,icon,tr,media,titleFor,localized,dateFor,
  stories:()=>articles,status:()=>feedMessage,retry:refresh});
const profiles=staffProfiles({element,tool,button,field,submit,screen,tr,feedback,run,canLeave,account,sectionNames,
  changed:value=>{dirty=value},backTo:fn=>{goBack=fn},rpc:(name,args)=>result(supabase.rpc(name,args))});
const workspace=staffWorkspace({element,button,icon,tr,dashboard,sectionNames,titleFor,localized,dateFor,
  edit,preview,publicPlanner,exams,board,faq,read:(fn,args)=>result(supabase.rpc(fn,args))});
finder=portalSearch({faq,element,icon,tr,course,publicPlanner,exams,board,reader,dateFor,
  news:()=>articles,feedStatus:()=>feedMessage});
document.querySelector('#langBtn').addEventListener('click',renderFeed);
renderFeed();
if (recovery) {
  dialog.showModal();
  run(()=>security.receive(recovery));
} else if (device.remembered && (!app || navigator.onLine)) resume().catch(()=>{});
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
