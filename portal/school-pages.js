const networks={instagram:'Instagram',facebook:'Facebook',youtube:'YouTube'};
const profile=(key,value)=>new RegExp('^https://(www[.])?'+key+'[.]com/[a-zA-Z0-9_@./-]+$').test(value);
const email=/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$/;
const phone=value=>/^[+]?[0-9() .-]+$/.test(value) && /^[0-9]{6,15}$/.test(value.replace(/[^0-9]/g,''));

export function schoolPages({element,icon,tool,tr,screen,field,submit,media,feedback,changed,
  dashboard,canLeave,backTo,supabase,rpc}) {
  const names=()=>({about:tr('Nuestra escuela','Our school'),contact:tr('Contacto','Contact')});
  const lang=()=>tr('es','en');
  const panels={};
  const live={};
  let serial=0,unavailable=false;
  for (const part of Object.keys(names())) {
    const fallback=byId(part).querySelector('.panel');
    const content=element('div');
    fallback.after(content);
    panels[part]={fallback,content};
  }
  function link(text,href) {
    const a=element('a',text);
    a.href=href;
    if (href.startsWith('https://')) {
      a.target='_blank';
      a.rel='noopener noreferrer';
      a.append(icon('external'));
    }
    return a;
  }
  function page(part,doc,language,photos=null) {
    const t=(es,en)=>language==='es'?es:en;
    const body=element('div','','school-page school-'+part);
    if (part==='about') {
      const copy=element('div','','school-copy');
      copy.append(element('h2',doc['title_'+language]),element('p',doc['body_'+language]));
      body.append(copy);
      if (photos) media.preview(body,doc,photos);
      else media.feed(body,doc,false);
      return body;
    }
    function row(key,name,...values) {
      const line=element('div','','school-line');
      const detail=element('div');
      detail.append(element('small',name),...values);
      line.append(icon(key),detail);
      body.append(line);
    }
    if (doc.address) row('pin',t('Dirección','Address'),element('p',doc.address));
    const phones=[doc.phone,doc.phone2].filter(phone);
    if (phones.length) row('phone',t('Teléfono','Phone'),...phones.map(v=>link(v,'tel:'+v.replace(/[^0-9+]/g,''))));
    if (email.test(doc.email)) row('mail',t('Correo electrónico','Email'),link(doc.email,'mailto:'+doc.email));
    const hours=doc['hours_'+language];
    if (hours) row('clock',t('Horario de atención','Office hours'),element('p',hours));
    const socials=Object.entries(networks).filter(([k])=>profile(k,doc[k])).map(([k,name])=>link(name,doc[k]));
    if (socials.length) row('external',t('Redes sociales','Social media'),...socials);
    return body;
  }
  function render() {
    for (const [part,{fallback,content}] of Object.entries(panels)) {
      fallback.hidden=!!live[part];
      content.replaceChildren();
      if (live[part]) content.append(page(part,live[part],lang()));
      else if (unavailable) content.append(tool('reload',tr('No se pudo cargar. Reintentar','Could not load. Retry'),load,'text-link'));
    }
  }
  async function load() {
    const request=++serial;
    const {data,error}=await supabase.rpc('get_school_pages');
    if (request!==serial) return;
    unavailable=!!error && !['PGRST202','42883'].includes(error.code);
    if (!error) Object.assign(live,data);
    render();
  }
  function shortcuts(active) {
    const links=element('div','','school-links');
    for (const [key,title] of Object.entries(names())) {
      const entry=tool(key,title,()=>{if (canLeave()) return dashboard(key)});
      entry.dataset.school=key;
      if (key===active) entry.setAttribute('aria-current','page');
      if (!active) entry.append(icon('edit'));
      links.append(entry);
    }
    return links;
  }
  function showError(part,code) {
    if (['PGRST202','42883'].includes(code)) {
      screen(names()[part],tool('reload',tr('Actualizar','Refresh'),()=>dashboard(part)));
      feedback.textContent=tr('Ejecutá escuela.sql en Supabase y actualizá.','Run escuela.sql in Supabase and refresh.');
    } else if (code==='P0001') {
      feedback.textContent=tr('La página cambió. Copiá tus cambios y volvé a abrirla.',
        'The page changed. Copy your changes and reopen it.');
    } else if (['media','23514'].includes(code)) {
      feedback.textContent=tr('Revisá las fotos y la conexión.','Check the photos and connection.');
    } else feedback.textContent=tr('No se completó la operación. Revisá los campos y la conexión.',
      'Action failed. Check the fields and connection.');
  }
  async function open(part) {
    const retry=tool('reload',tr('Actualizar','Refresh'),()=>dashboard(part));
    const header=element('div','','list-heading');
    header.append(element('h2',names()[part]),retry);
    screen('',shortcuts(part),header,element('p',tr('Cargando…','Loading…')));
    const state=await rpc({part,action:'read'}).catch(e=>{screen('',shortcuts(part),header);throw e});
    edit(part,state);
  }
  function edit(part,state) {
    const about=part==='about';
    const doc=state.draft??state.published??{};
    const form=element('form','','school-form plan-form');
    form.noValidate=true;
    const status=state.draft?(state.published?tr('Borrador · La versión publicada sigue visible','Draft · Previous version is still live'):
      tr('Borrador sin publicar','Unpublished draft')):state.published?tr('Publicado','Published'):tr('Sin publicar','Not published');
    const head=element('div','','school-heading');
    head.append(element('h2',names()[part]),element('small',status));
    form.append(head);
    const fields={};
    function add(host,key,title,type='text',max=300) {
      const input=field(host,key,title,type,doc[key]??'');
      input.required=false;
      input.maxLength=max;
      fields[key]=input;
      return input;
    }
    let photos;
    if (about) {
      const pair=element('div','','school-texts');
      for (const code of ['es','en']) {
        const block=element('div');
        block.append(element('h3',code==='es'?tr('Español','Spanish'):tr('Inglés','English')));
        add(block,'title_'+code,tr('Título','Title'),'text',180).lang=code;
        add(block,'body_'+code,tr('Descripción','Description'),'textarea',20000).lang=code;
        pair.append(block);
      }
      form.append(pair);
      photos=media.editor(form,doc.media,{photosOnly:true});
    } else {
      form.append(element('p',tr('Usá datos institucionales confirmados. Los campos vacíos no se muestran.',
        'Use confirmed school details. Empty fields stay hidden.'),'school-hint'));
      add(form,'address',tr('Dirección','Address'));
      const pair=element('div','','plan-fields');
      add(pair,'phone',tr('Teléfono','Phone'),'tel',32);
      add(pair,'phone2',tr('Otro teléfono','Second phone'),'tel',32);
      form.append(pair);
      add(form,'email',tr('Correo electrónico','Email'),'email',254);
      const hours=element('div','','school-texts');
      add(hours,'hours_es',tr('Atención · Español','Office hours · Spanish')).lang='es';
      add(hours,'hours_en',tr('Atención · Inglés','Office hours · English')).lang='en';
      form.append(hours,element('h3',tr('Redes sociales','Social media')),
        element('small',tr('Pegá el enlace al perfil oficial, sin parámetros.','Paste the official profile link without query parameters.')));
      for (const [key,title] of Object.entries(networks)) {
        add(form,key,title,'url').placeholder='https://'+key+'.com/'+tr('perfil','profile');
      }
    }
    const error=element('p','','feedback');
    error.setAttribute('role','alert');
    form.append(error);
    const read=()=>Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value.trim()]));
    function validate(data,complete) {
      if (complete && about && Object.values(data).some(v=>!v))
        return tr('Completá los títulos y las descripciones en ambos idiomas.','Complete both titles and descriptions.');
      if (about) return '';
      if (complete && !Object.values(data).some(Boolean)) return tr('Ingresá un dato de contacto.','Enter at least one contact detail.');
      if (complete && !!data.hours_es!==!!data.hours_en) return tr('Completá los horarios en ambos idiomas.','Enter office hours in both languages.');
      if ([data.phone,data.phone2].some(v=>v && !phone(v))) return tr('Revisá los teléfonos. Usá de 6 a 15 dígitos.','Check the phone numbers. Use 6 to 15 digits.');
      if (data.email && !email.test(data.email)) return tr('Revisá el correo electrónico.','Check the email address.');
      for (const [key,title] of Object.entries(networks)) {
        if (data[key] && !profile(key,data[key])) return tr('Revisá el enlace de ','Check the link for ')+title+'.';
      }
      return '';
    }
    async function update(action) {
      let data;
      if (['save','publish'].includes(action)) {
        data=read();
        error.textContent=validate(data,action==='publish');
        if (error.textContent) {error.scrollIntoView({block:'center'});return}
        if (action==='publish' && !confirm(tr('¿Publicar los cambios en ','Publish changes to ')+names()[part]+'?')) return;
        await photos?.save(data);
      } else {
        const question=action==='discard'?tr('¿Descartar el borrador y los cambios sin guardar?','Discard the draft and unsaved changes?'):
          tr('¿Retirar la página y conservar solo el último borrador guardado o, si no hay uno, la publicación?',
            'Withdraw this page and keep only the saved draft, or the publication if there is no draft?');
        if (!confirm(question)) return;
      }
      const next=await rpc({part,action,expected:state.revision,doc:data});
      if (action==='publish' || action==='withdraw') {
        live[part]=next.published;
        render();
        // If the initial response is still in flight, fetch both current pages.
        if (!((about?'contact':'about') in live)) load();
      }
      edit(part,next);
      feedback.textContent={save:tr('Borrador guardado.','Draft saved.'),publish:tr('Página publicada.','Page published.'),
        withdraw:tr('Página retirada.','Page withdrawn.'),discard:tr('Borrador descartado.','Draft discarded.')}[action];
    }
    const back=()=>{if (canLeave()) return dashboard('home')};
    const preview=element('div','','school-preview');
    preview.hidden=true;
    function showPreview() {
      const data=read();
      error.textContent=validate(data,true);
      if (error.textContent) {error.scrollIntoView({block:'center'});return}
      const resume=()=>{
        preview.hidden=true;
        preview.replaceChildren();
        form.hidden=false;
        backTo(back);
        see.focus();
      };
      const done=tool('back',tr('Seguir editando','Continue editing'),resume,'back-link');
      function show(code) {
        const other=code==='es'?'en':'es';
        const bar=element('div','','list-heading');
        bar.append(done,tool('eye',other==='es'?'Español':'English',()=>show(other)));
        preview.replaceChildren(bar,page(part,data,code,photos?.items));
        done.focus();
      }
      backTo(resume);
      form.hidden=true;
      preview.hidden=false;
      show(lang());
    }
    const see=tool('eye',tr('Vista previa','Preview'),showPreview,'school-see');
    submit(form,tr('Publicar','Publish'),()=>update('publish'),
      tool('draft',tr('Guardar borrador','Save draft'),()=>update('save'),'school-save'),see);
    const manage=element('div','','school-manage');
    manage.append(tool('back',tr('Volver','Back'),back));
    if (state.draft) manage.append(tool('restore',tr('Descartar borrador','Discard draft'),()=>update('discard'),'school-discard'));
    if (state.published) manage.append(tool('archive',tr('Retirar','Withdraw'),()=>update('withdraw'),'school-withdraw'));
    form.append(manage);
    form.oninput=()=>changed(true);
    screen('',shortcuts(part),form,preview);
    backTo(back);
  }
  return {names,shortcuts,render,load,open,showError};
}
