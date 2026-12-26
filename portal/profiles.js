// Only a small, re-encoded square is sent. The original file never leaves the device.
async function thumbnail(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024) throw Error();
  const source=await createImageBitmap(file);
  try {
    const edge=Math.min(source.width,source.height);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const pen=canvas.getContext('2d');
    pen.fillStyle='#fff4c6';
    pen.fillRect(0,0,192,192);
    pen.drawImage(source,(source.width-edge)/2,(source.height-edge)/2,edge,edge,0,0,192,192);
    for (const quality of [.86,.68,.45]) {
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
      if (data && data.length<=43688) return data;
    }
    throw Error();
  } finally { source.close(); }
}

export function staffProfiles({element,tool,button,field,submit,screen,tr,feedback,run,canLeave,changed,backTo,
  account,sectionNames,rpc}) {
  let data=null,missing=false,epoch=0;
  function clear() { epoch++; data=null; missing=false; }
  function applyLanguage() {
    if (data?.language && data.language!=='auto' && data.language!==tr('es','en')) {
      document.querySelector('#langBtn').click();
    }
  }
  async function load() {
    clear();
    const version=epoch;
    try {
      const result=await rpc('my_school_profile',{});
      if (version===epoch && Number.isInteger(result?.revision)) data=result;
    } catch(error) {
      if (error.code==='42501' || error.status===401) throw error;
      missing=['PGRST202','42883'].includes(error.code);
    }
  }
  function avatar(photo,name) {
    if (!photo) return element('b',Array.from(name)[0]?.toUpperCase()||'•','initial');
    const img=element('img','','initial');
    img.alt='';
    img.src='data:image/jpeg;base64,'+photo;
    return img;
  }
  function greeting(text) {
    return data?.first ? text.slice(0,-1)+', '+data.first+'!' : text;
  }
  function header(email,role,admin) {
    const box=element('div','','profile-card');
    const row=element('div','','profile');
    const copy=element('div');
    const name=[data?.first,data?.last].filter(Boolean).join(' ');
    copy.append(element('h3',name||email),element('p',[role,data?.job].filter(Boolean).join(' · ')));
    if (name) copy.append(element('small',email));
    row.append(avatar(data?.photo,name||email),copy);
    box.append(row);
    const actions=element('div','','profile-buttons');
    if (data) {
      actions.append(tool('edit',tr('Editar perfil','Edit profile'),editor,'edit-profile'));
      if (admin) actions.append(tool('clock',tr('Actividad','Activity'),activity,'view-activity'));
    } else {
      box.append(element('p',missing?tr('Falta instalar la actualización de perfiles 1.95.',
        'Install the 1.95 profiles update.'):tr('No pudimos cargar tu perfil.','Could not load your profile.')));
      actions.append(tool('reload',tr('Reintentar','Retry'),async()=>{await load();account()}));
    }
    box.append(actions);
    return box;
  }
  function editor() {
    const form=element('form','','profile-editor');
    const back=()=>{if (canLeave()) account()};
    let photo=data.photo||'';
    const picture=element('div','','profile-picture');
    const frame=element('span');
    const file=element('input');
    file.type='file';
    file.accept='image/jpeg,image/png,image/webp';
    file.hidden=true;
    file.setAttribute('aria-label',tr('Foto de perfil','Profile photo'));
    const erase=tool('remove',tr('Quitar','Remove'),()=>{photo='';changed(true);draw()},'erase-photo');
    function draw() {
      frame.replaceChildren(avatar(photo,data.first||''));
      erase.hidden=!photo;
    }
    const photoError=element('p','','feedback');
    photoError.setAttribute('role','alert');
    file.onchange=()=>{
      const selected=file.files[0];
      file.value='';
      if (!selected) return;
      run(async()=>{
        try {
          photo=await thumbnail(selected);
          if (!form.isConnected) return;
          changed(true);
          photoError.textContent='';
          draw();
        } catch {
          photoError.textContent=tr('Usá una imagen JPG, PNG o WebP de hasta 10 MB.',
            'Choose a JPG, PNG or WebP image up to 10 MB.');
        }
      });
    };
    const pick=tool('picture',tr('Elegir foto','Choose photo'),()=>{});
    pick.onclick=()=>file.click();
    picture.append(frame,pick,erase,file);
    draw();
    form.append(tool('back',tr('Cuenta','Account'),back,'back-link'),picture,photoError,
      element('small',tr('La foto y el cargo solo se ven en tu cuenta.','Only you can see your photo and job title.')));
    const fields=element('div','','profile-fields');
    const inputs={};
    for (const [key,text,max] of [['first',tr('Nombre','First name'),40],['last',tr('Apellido','Last name'),60],
      ['job',tr('Cargo en la escuela','Job title'),80]]) {
      const input=field(fields,key,text,'text',data[key]||'');
      input.required=false;
      input.maxLength=max;
      inputs[key]=input;
    }
    function option(key,title,values) {
      const wrap=element('label',title);
      const select=element('select');
      select.name=key;
      for (const [value,label] of Object.entries(values)) select.add(new Option(label,value));
      if (data[key]) select.value=data[key];
      wrap.append(select);
      fields.append(wrap);
      inputs[key]=select;
    }
    option('language',tr('Idioma al entrar','Language on entry'),{auto:tr('Usar el del sitio','Use site language'),es:'Español',en:'English'});
    option('start',tr('Abrir al entrar','Open on entry'),{home:tr('Inicio','Home'),news:tr('Noticias','News'),draft:tr('Borradores de noticias','News drafts')});
    const opt=element('label','','remember-device');
    const signature=element('input');
    signature.type='checkbox';
    signature.name='signature';
    signature.checked=!!data.signature;
    const info=element('span',tr('Firmar mis próximas noticias','Sign my future stories'));
    info.append(element('small',tr('Tu nombre y apellido serán públicos. Cambiar esta opción no modifica las firmas ya publicadas.',
      'Your first and last name will be public. Changing this setting keeps existing bylines.')));
    opt.append(signature,info);
    form.append(fields,opt);
    const error=element('p','','feedback');
    error.setAttribute('role','alert');
    form.append(error);
    form.oninput=()=>{
      changed(true);
      if (!error.querySelector('button')) error.textContent='';
    };
    submit(form,tr('Guardar perfil','Save profile'),async()=>{
      const doc={photo,signature:signature.checked};
      for (const [key,input] of Object.entries(inputs)) doc[key]=input.value.trim();
      if (doc.signature && !doc.first) {
        error.textContent=tr('Escribí tu nombre para firmar.','Enter your first name to sign stories.');
        inputs.first.focus();
        return;
      }
      const current=epoch;
      try {
        const saved=await rpc('my_school_profile',{doc,expected:data.revision});
        if (!form.isConnected || current!==epoch) return;
        data=saved;
        applyLanguage();
        account();
        feedback.textContent=tr('Perfil guardado.','Profile saved.');
      } catch (e) {
        if (e.code==='42501' || e.status===401) throw e;
        if (e.code==='P0001') {
          error.replaceChildren(tr('Tu perfil cambió en otro dispositivo. ','Your profile changed on another device. '),
            button(tr('Volver a cargar','Reload'),async()=>{if (canLeave()) {await load(); account()}}));
        } else error.textContent=tr('No se guardaron los cambios. Revisá los datos e intentá de nuevo.',
          'Changes were not saved. Check your details and try again.');
      }
    },button(tr('Cancelar','Cancel'),back));
    screen(tr('Editar perfil','Edit profile'),form);
    backTo(back);
  }
  async function activity() {
    const current=epoch;
    const records=await rpc('school_activity',{});
    if (current!==epoch) return;
    const area=sectionNames();
    const verbs={save:tr('Guardó un borrador','Saved a draft'),discard:tr('Descartó un borrador','Discarded a draft'),
      edit:tr('Editó','Edited'),publish:tr('Publicó','Published'),delete:tr('Eliminó','Deleted'),
      withdraw:tr('Retiró','Withdrew'),archive:tr('Archivó','Archived'),restore:tr('Restauró','Restored')};
    const list=element('div','','staff-history');
    list.append(tool('back',tr('Cuenta','Account'),account,'back-link'),
      element('p',tr('Últimos 300 cambios de contenido · Hora de Córdoba','Latest 300 content changes · Córdoba time'),'team-note'));
    for (const item of records) {
      const row=element('div','','history-item');
      const date=new Date(item.at).toLocaleString(tr('es-AR','en-GB'),{timeZone:'America/Argentina/Cordoba',dateStyle:'medium',timeStyle:'short'});
      row.append(element('small',date),element('h3',[verbs[item.action],area[item.area],tr(item.title_es,item.title_en)||item.ref].filter(Boolean).join(' · ')),
        element('p',item.who||tr('Cuenta eliminada','Deleted account')));
      list.append(row);
    }
    if (!records.length) list.append(element('p',tr('Todavía no hay actividad.','No activity yet.')));
    screen(tr('Actividad','Activity'),list);
    backTo(account);
  }
  return {clear,header,greeting,load,applyLanguage,get start(){return data?.start||'home'}};
}
