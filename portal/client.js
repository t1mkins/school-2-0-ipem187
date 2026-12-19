import {createClient} from '@supabase/supabase-js';

const projectUrl = 'IPEM_PROJECT_URL';
const supabase = createClient(projectUrl,'IPEM_PUBLIC_KEY',{
  auth:{persistSession:false, detectSessionInUrl:false, autoRefreshToken:true}
});
const dialog = document.querySelector('#staff');
const title = element('h2');
title.id='staffTitle';
const body = element('div');
const feedback = element('p','','feedback');
feedback.setAttribute('role','status');
const close = button('×',()=>dialog.close(),'text-link exit');
dialog.append(close,title,body,feedback);

const es = () => document.documentElement.lang.startsWith('es');
const tr = (spanish,english) => es() ? spanish : english;
const access = () => tr('Ingreso del personal','Staff sign-in');
let role = null;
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
  title.textContent=heading;
  feedback.textContent='';
  body.replaceChildren(...children);
  dialog.scrollTop=0;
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
  const disabled = [...dialog.querySelectorAll('button,input,textarea')];
  disabled.forEach(node=>node.disabled=true);
  try { await action(); }
  catch (error) {
    const accessError = error.code==='42501' || error.status===401;
    if (accessError && role) await endSession();
    feedback.textContent = error.code==='23514'
      ? tr('Revisá los títulos y textos en ambos idiomas.','Check both titles and both texts.')
      : error.code==='P0001'
      ? tr('Hay una versión más nueva. Volvé a cargar la lista.','A newer version exists. Reload the list.')
      : accessError ? tr('Acceso denegado. Verificá tu rol.','Access denied. Check your role.')
      : tr('No se completó la operación. Revisá los datos y la conexión.','Action failed. Check your details and connection.');
  } finally {
    busy=false;
    disabled.forEach(node=>node.disabled=false);
  }
}
dialog.oncancel=e=>{if(busy) e.preventDefault()};
dialog.onclose=()=>{
  body.replaceChildren();
  feedback.textContent='';
  if (invitation) run(endSession);
};

function renderFeed() {
  const heading = role ? tr('Panel del personal','Staff panel') : access();
  document.querySelectorAll('.open-staff').forEach(btn=>btn.textContent=heading);
  close.setAttribute('aria-label',tr('Cerrar','Close'));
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
      const code=es()?'es':'en';
      const article=element('article','','news-card');
      const copy=element('div','','news-body');
      const text=row.content['body_'+code];
      const date=new Date(row.published_at).toLocaleDateString(es()?'es-AR':'en-GB',
        {timeZone:'America/Argentina/Cordoba',dateStyle:'medium'});
      copy.append(element('div',date,'meta'),element('h3',row.content['title_'+code]),
        element('p',compact && text.length>150 ? text.slice(0,150)+'…' : text));
      if (compact) {
        const link=element('a',tr('Leer más →','Read more →'),'read');
        link.href='#story-'+row.id;
        copy.append(link);
      } else article.id='story-'+row.id;
      article.append(copy);
      root.append(article);
    }
  }
}

function published() {
  return supabase.from('publications').select('id,content,version,published_at,archived_at')
    .eq('kind','news').order('published_at',{ascending:false});
}
async function refresh() {
  const serial=++feedRequest;
  const {data,error}=await published().is('archived_at',null);
  if (serial!==feedRequest) return;
  articles=error ? [] : data;
  feedMessage=error ? 'error' : articles.length ? '' : 'empty';
  renderFeed();
}
async function endSession() {
  role=null;
  invitation=false;
  screen(access());
  await supabase.auth.signOut({scope:'local'});
  renderFeed();
  signIn();
}
async function checkRole() {
  const next=await result(supabase.rpc('my_staff_role'));
  if (!['editor','admin'].includes(next)) {
    await endSession();
    feedback.textContent=tr('La administración debe asignarte un rol.','An administrator must assign your role.');
    return;
  }
  role=next;
  renderFeed();
  await dashboard();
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
      await checkRole();
    }
  },...actions);
  const hint=link ? tr('En tu correo, mantené presionado “Accept invitation” y copiá el enlace sin abrirlo. Pegalo acá. No lo compartas.',
    'In your email, press and hold “Accept invitation” and copy the link without opening it. Paste it here. Keep it private.')
    : code ? tr('Usá el código que recibiste por correo.','Use the code in your invitation email.')
    : tr('Solo para personal invitado.','For invited staff only.');
  screen(link||code ? tr('Aceptar invitación','Accept invitation') : access(),element('p',hint),form);
}
function choosePassword(email) {
  const form=element('form');
  const account=field(form,'email',tr('Cuenta invitada','Invited account'),'email',email);
  account.readOnly=true;
  account.autocomplete='username';
  const password=field(form,'password',tr('Nueva contraseña · 12 caracteres como mínimo','New password · 12 characters minimum'),'password');
  const confirm=field(form,'repeat',tr('Repetí la contraseña','Repeat password'),'password');
  for (const field of [password,confirm]) {field.minLength=12;field.autocomplete='new-password'}
  submit(form,tr('Guardar contraseña','Save password'),async()=>{
    if (password.value!==confirm.value) {
      feedback.textContent=tr('Las contraseñas no coinciden.','Passwords do not match.');
      return;
    }
    await result(supabase.auth.updateUser({password:password.value}));
    invitation=false;
    await checkRole();
  });
  screen(tr('Activá tu cuenta','Activate your account'),form);
}

function edit(draft=null,original=null) {
  const form=element('form');
  const source=draft || original;
  const fields={};
  let id=draft?.id;
  for (const code of ['es','en']) {
    form.append(element('h3',code==='es'?'Español':'English'));
    for (const part of ['title','body']) {
      const key=part+'_'+code;
      const header=part==='title';
      const f=field(form,key,header?tr('Título','Title'):tr('Texto','Body'),header?'text':'textarea',source?.content[key]||'');
      f.lang=code;
      f.maxLength=header?180:20000;
      fields[key]=f;
    }
  }
  async function save() {
    const content=Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,f.value.trim()]));
    const entry={kind:'news',content};
    if (original) Object.assign(entry,{publication_id:original.id,base_version:original.version});
    const table=supabase.from('submissions');
    const action=id ? table.update({content}).eq('id',id).eq('state','draft') : table.insert(entry);
    const row=await result(action.select('id').single());
    id=row.id;
  }
  submit(form,tr('Publicar','Publish'),async()=>{
    if(!window.confirm(tr('¿Publicar esta noticia para todos los visitantes?','Publish this story for all visitors?'))) return;
    await save();
    await result(supabase.rpc('publish_news',{draft_id:id}));
    await refresh();
    await dashboard();
    feedback.textContent=tr('Noticia publicada.','Story published.');
  },button(tr('Guardar borrador','Save draft'),async()=>{
    await save();
    await dashboard();
    feedback.textContent=tr('Borrador guardado.','Draft saved.');
  }),button(tr('Volver','Back'),dashboard));
  screen(source ? tr('Editar noticia','Edit story') : tr('Nueva noticia','New story'),form);
}

async function dashboard() {
  const list=element('div');
  screen(role==='admin'?tr('Administración','Administration'):tr('Redacción','News desk'),
    group(button(tr('Nueva noticia','New story'),()=>edit(),'btn primary'),
      button(tr('Cerrar sesión','Sign out'),endSession)),list);
  const drafts=await result(supabase.from('submissions').select('id,content').eq('kind','news').eq('state','draft'));
  list.append(element('h3',tr('Borradores','Drafts')));
  if(!drafts.length) list.append(element('p',tr('No hay borradores.','No drafts.')));
  for(const draft of drafts) {
    const name=draft.content[es()?'title_es':'title_en'] || tr('Sin título','Untitled');
    list.append(button(name,()=>edit(draft),'text-link entry'));
  }
  if(role!=='admin') return;
  const all=await result(published());
  list.append(element('h3',tr('Noticias','News')));
  for(const row of all) {
    const item=element('div','','entry');
    const archive=!row.archived_at;
    const verb=archive ? tr('Retirar','Unpublish') : tr('Restaurar','Restore');
    const name=row.content[es()?'title_es':'title_en'];
    item.append(element('strong',name),group(button(tr('Editar','Edit'),()=>edit(null,row)),button(verb,async()=>{
      if(!window.confirm(verb+' · '+name+'?')) return;
      await result(supabase.rpc('set_news_archived',{news_id:row.id,expected_version:row.version,archive}));
      await refresh();
      await dashboard();
    })));
    list.append(item);
  }
}

document.querySelectorAll('.open-staff').forEach(btn=>btn.onclick=()=>run(async()=>{
  dialog.showModal();
  if (role) await dashboard();
  else signIn();
}));
document.querySelector('#langBtn').addEventListener('click',renderFeed);
renderFeed();
refresh().then(()=>{
  if (location.hash.startsWith('#story-') && document.getElementById(location.hash.slice(1))) {
    window.dispatchEvent(new Event('hashchange'));
  }
});
