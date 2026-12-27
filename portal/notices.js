import {dateLabel} from './plan-public.js';

export function notices({refreshSearch,course:preference,element,icon,tr,supabase,media,tool,screen,field,submit,feedback,
  canLeave,changed,backTo,dashboard,rpc}) {
  const name=()=>tr('Avisos','Notices');
  const local=(doc,field)=>doc[field+'_'+tr('es','en')];
  const priorities=()=>({
    urgent:tr('Urgente','Urgent'),important:tr('Importante','Important'),
    reminder:tr('Recordatorio','Reminder'),info:tr('Informativo','Information')
  });
  const shifts=(full=true)=>['M','T'].map(id=>{
    const shift=label('turn'+id);
    return [id,full?tr('Turno '+shift.toLowerCase(),shift+' shift'):shift];
  });
  const groups=()=>classes.flatMap(id=>{
    const year=id[0];
    const group=[id,groupLabel(id)];
    return id[1]==='A'?[[year,tr(year+'° Año','Year '+year)],group]:[group];
  });
  const audience=()=>[['all',tr('Toda la escuela','Whole school')],...shifts(),...groups()];
  function when(doc) {
    const start=dateLabel(doc.starts,{dateStyle:'medium'});
    if (!doc.ends) return tr('Desde ','From ')+start;
    return doc.ends===doc.starts?start:start+' – '+dateLabel(doc.ends,{dateStyle:'medium'});
  }
  const featured=doc=>doc.pinned || doc.priority==='urgent';
  function select(parent,key,title,options,value) {
    const wrap=element('label',title);
    const box=element('select');
    box.name=key;
    for (const [id,text] of options) box.add(new Option(text,id));
    box.value=value;
    wrap.append(box);
    parent.append(wrap);
    return box;
  }
  function meta(doc) {
    const line=element('div','','notice-meta');
    line.append(element('b',priorities()[doc.priority],'notice-tag '+doc.priority),
      element('span',Object.fromEntries(audience())[doc.audience]));
    return line;
  }
  const page=byId('announcements');
  const intro=page.querySelector('.page-title p');
  const samples=page.querySelector('.listing');
  const panel=element('div','','notice-board');
  const banner=element('div','','notice-banner wrap');
  document.querySelector('#home .hero').after(banner);
  const personal=element('section','','content wrap course-notices');
  personal.hidden=true;
  document.querySelector('#home .home-columns').before(personal);
  page.append(panel);
  let status='loading',items=[],group='',shift='',serial=0,timer,deadline=0;
  // Audience is a filter for public information, never an access restriction.
  const matches=target=>target==='all' || (['M','T'].includes(target)
    ? !shift || shift===target : !group || target.startsWith(group) || group.startsWith(target));
  function render() {
    refreshSearch();
    samples.hidden=intro.hidden=status!=='missing';
    panel.replaceChildren();
    banner.replaceChildren();
    personal.replaceChildren();
    personal.hidden=true;
    if (status==='missing') return;
    if (status!=='ready') {
      panel.append(element('p',status==='loading'?tr('Cargando avisos…','Loading notices…'):
        tr('No se pudieron cargar los avisos.','Notices could not be loaded.')));
      if (status==='error') panel.append(tool('reload',tr('Reintentar','Retry'),load,'text-link'));
      return;
    }
    const chosen=preference.selected;
    const relevant=items.filter(({content:{audience}})=>!chosen ||
      ['all',chosen.shift,chosen.group,chosen.group[0]].includes(audience));
    const highlights=relevant.filter(row=>featured(row.content));
    const others=chosen?relevant.filter(row=>!featured(row.content)).slice(0,3):[];
    if (others.length) {
      const head=element('div','','section-head');
      const all=element('a',tr('Ver todos','View all'),'text-link');
      all.href='#announcements';
      all.append(icon('arrow'));
      head.append(element('h2',tr('Mis avisos','My notices')),all);
      personal.append(head);
      personal.hidden=false;
    }
    for (const {id,content} of [...highlights,...others]) {
      const link=element('a','','notice-lead');
      link.href='#notice-'+id;
      link.onclick=()=>{
        if (!matches(content.audience)) {
          course.value=turn.value='';
          draw();
        }
      };
      const copy=element('div');
      copy.append(meta(content),element('strong',local(content,'title')));
      link.append(icon('avisos'),copy,icon('arrow'));
      (featured(content)?banner:personal).append(link);
    }
    if (!items.length) {
      panel.append(element('p',tr('No hay avisos vigentes.','There are no active notices.')));
      return;
    }
    const filters=element('div','','notice-filters');
    const course=select(filters,'course',tr('Curso','Class'),[['',tr('Todos','All')],...groups()],group);
    const turn=select(filters,'shift',tr('Turno','Shift'),[['',tr('Todos','All')],...shifts(false)],shift);
    const list=element('div');
    list.setAttribute('aria-live','polite');
    panel.append(filters,list);
    function draw() {
      group=course.value;
      shift=turn.value;
      list.replaceChildren();
      for (const {id,content} of items) {
        if (!matches(content.audience)) continue;
        const card=element('article','','notice-card');
        card.id='notice-'+id;
        const line=meta(content);
        line.append(element('small',when(content)));
        card.append(line,element('h2',local(content,'title')),element('p',local(content,'body')));
        media.feed(card,content,false);
        list.append(card);
      }
      if (!list.childElementCount) list.append(element('p',tr('No hay avisos para esta selección.','No notices match these filters.')));
    }
    course.onchange=turn.onchange=draw;
    draw();
  }
  async function load() {
    const request=++serial;
    clearTimeout(timer);
    if (deadline && Date.now()>=deadline) {items=[];status='loading';render()}
    const {data,error}=await supabase.rpc('get_school_notices');
    if (request!==serial) return;
    status=['PGRST202','42883'].includes(error?.code)?'missing':error?'error':'ready';
    items=data?.items??[];
    const wait=error?60000:Math.max(1,data.seconds??60)*1000;
    deadline=Date.now()+wait;
    timer=setTimeout(load,wait);
    render();
    if (location.hash.startsWith('#notice-')) {
      if (status==='ready' && !byId(location.hash.slice(1))) {
        try { history.replaceState(null,'','#announcements'); } catch {location.hash='announcements'}
      }
      displayPage();
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && deadline && Date.now()>=deadline) load();
  });

  const reload=()=>dashboard('avisos');
  function showError(code) {
    if (['PGRST202','42883'].includes(code)) {
      screen(name(),tool('reload',tr('Actualizar','Refresh'),reload));
      feedback.textContent=tr('Ejecutá avisos.sql en Supabase y actualizá la sección.','Run avisos.sql in Supabase and refresh this section.');
    } else if (code==='P0001') {
      feedback.textContent=tr('Otro administrador cambió este aviso. Copiá tus cambios y volvé a abrirlo.',
        'Another administrator changed this notice. Copy your changes and reopen it.');
    } else if (['media','23514'].includes(code)) {
      feedback.textContent=tr('Revisá los archivos adjuntos y la conexión.','Check your attachments and connection.');
    } else feedback.textContent=tr('Revisá las fechas, los textos y la conexión.','Check dates, text and connection.');
  }
  async function open(compose=false) {
    const heading=element('div','','list-heading');
    heading.append(element('h2',name()),tool('reload',tr('Actualizar','Refresh'),reload));
    const desk=element('div','','plan-desk');
    desk.append(heading,element('p',tr('Cargando…','Loading…')));
    screen('',desk);
    const state=await rpc({action:'read'}).catch(error=>{
      desk.replaceChildren(heading);
      throw error;
    });
    const statuses={
      all:tr('Todos','All'),live:tr('Vigentes','Active'),draft:tr('Borradores','Drafts'),
      planned:tr('Programados','Scheduled'),past:tr('Vencidos','Expired')
    };
    const phaseLabel={live:tr('Vigente','Active'),draft:tr('Borrador','Draft'),
      planned:tr('Programado','Scheduled'),past:tr('Vencido','Expired')};
    function phase(doc) {
      return !doc?'draft':doc.starts>state.today?'planned':doc.ends && doc.ends<state.today?'past':'live';
    }
    async function change(action,row,doc) {
      await rpc({action,notice_id:row?.id,expected:row?.revision,doc});
      changed(false);
      if (!['save','discard'].includes(action)) await load();
      await reload();
      feedback.textContent={
        save:tr('Borrador guardado.','Draft saved.'),discard:tr('Cambios descartados.','Changes discarded.'),
        publish:phase(doc)==='planned'?tr('Aviso programado.','Notice scheduled.'):tr('Aviso publicado.','Notice published.'),
        withdraw:tr('Aviso retirado. Quedó como borrador.','Notice withdrawn and kept as a draft.'),
        delete:tr('Aviso eliminado.','Notice deleted.')
      }[action];
    }
    const newLabel=tr('Nuevo aviso','New notice');
    const editLabel=tr('Editar aviso','Edit notice');
    function edit(row) {
      const doc=row?.draft??row?.published;
      const form=element('form','','plan-form notice-form');
      const back=()=>{if (canLeave()) return reload()};
      const fields=element('div','','plan-fields');
      const priority=select(fields,'priority',tr('Prioridad','Priority'),Object.entries(priorities()),doc?.priority??'info');
      const audienceBox=select(fields,'audience',tr('Destinatarios','Audience'),audience(),doc?.audience??'all');
      const start=field(fields,'starts',tr('Desde','Start date'),'date',doc?.starts??state.today);
      const end=field(fields,'ends',tr('Hasta (opcional)','End (optional)'),'date',doc?.ends??'');
      end.required=false;
      start.min=end.min='2000-01-01';
      start.max=end.max='2099-12-31';
      const pin=element('input');
      pin.name='pinned';
      pin.type='checkbox';
      pin.checked=doc?.pinned??false;
      const toggle=element('label','','remember-device');
      toggle.append(pin,tr('Fijar en Inicio','Pin to Home'));
      const urgent=element('p',tr('Los avisos urgentes siempre aparecen en Inicio.','Urgent notices always appear on Home.'),'team-note');
      priority.onchange=()=>{toggle.hidden=priority.value==='urgent';urgent.hidden=!toggle.hidden};
      priority.onchange();
      form.append(tool('back',tr('Volver','Back'),back,'back-link'),element('h2',row?editLabel:newLabel),fields,
        element('small',tr('Fechas de Córdoba, último día incluido. Los avisos son públicos para todos.',
          'Córdoba dates include the last day. All notices are public.')),toggle,urgent);
      const texts={};
      for (const lang of ['es','en']) {
        form.append(element('h3',lang==='es'?tr('Español','Spanish'):tr('Inglés','English')));
        for (const key of ['title','body']) {
          const title=key==='title';
          const id=key+'_'+lang;
          texts[id]=field(form,id,title?tr('Título','Title'):tr('Mensaje','Message'),title?'text':'textarea',doc?.[id]??'');
          texts[id].maxLength=title?180:20000;
          texts[id].lang=lang;
        }
      }
      const attachments=media.editor(form,doc?.media);
      const error=element('p','','feedback');
      error.setAttribute('role','alert');
      form.append(error);
      async function save(action) {
        const content={priority:priority.value,audience:audienceBox.value,pinned:pin.checked,starts:start.value,ends:end.value};
        for (const [key,node] of Object.entries(texts)) content[key]=node.value.trim();
        if (!start.value || Object.values(texts).some(node=>!node.value.trim())) {
          error.textContent=tr('Completá la fecha y los textos en ambos idiomas.','Enter the start date and both translations.');
        } else if (end.value && (end.value<start.value || (action==='publish' && end.value<state.today))) {
          error.textContent=tr('Revisá la fecha de finalización.','Check the end date.');
        } else {
          error.textContent='';
          const question=start.value>state.today?tr('¿Programar este aviso?','Schedule this notice?'):
            tr('¿Publicar este aviso?','Publish this notice?');
          if (action==='publish' && !confirm(question+'\n'+local(content,'title')+'\n'+
            Object.fromEntries(audience())[content.audience]+' · '+when(content))) return;
          await attachments.save(content);
          return change(action,row,content);
        }
        error.scrollIntoView({block:'center'});
      }
      submit(form,tr('Publicar aviso','Publish notice'),()=>save('publish'),
        tool('draft',tr('Guardar borrador','Save draft'),()=>save('save')));
      const publish=form.querySelector('[type=submit]');
      function buttonLabel() {
        publish.textContent=start.value>state.today?tr('Programar aviso','Schedule notice'):tr('Publicar aviso','Publish notice');
      }
      start.onchange=buttonLabel;
      buttonLabel();
      form.oninput=form.onchange=()=>changed(true);
      screen('',form);
      backTo(back);
    }
    if (compose===true) return edit();
    if (compose?.id) {
      const target=state.items.find(row=>row.id===compose.id);
      if (target) return edit(target);
      feedback.textContent=tr('El aviso cambió. Revisá la lista.','The notice changed. Check the list.');
    }
    const controls=element('div','','notice-controls');
    controls.append(tool('add',newLabel,()=>edit(),'btn primary'));
    const filter=select(controls,'status',tr('Estado','Status'),Object.entries(statuses),'all');
    const list=element('div','','notice-list');
    desk.replaceChildren(heading,controls,list);
    function draw() {
      list.replaceChildren();
      for (const row of state.items) {
        const phaseKey=phase(row.published);
        if (!['all',phaseKey].includes(filter.value) && !(filter.value==='draft' && row.draft)) continue;
        const doc=row.published??row.draft;
        const entry=element('article','','record');
        const line=meta(doc);
        line.append(element('small',phaseLabel[phaseKey]+' · '+when(doc)));
        entry.append(line,element('h3',local(doc,'title')));
        if (featured(doc) && phaseKey==='live') entry.append(element('small',tr('Destacado en Inicio','Featured on Home')));
        if (row.draft && row.published) entry.append(element('p',tr('Borrador: ','Draft: ')+local(row.draft,'title')));
        const actions=element('div','','actions');
        actions.append(tool('edit',tr('Editar','Edit'),()=>edit(row)));
        function command(key,title,action,question) {
          actions.append(tool(key,title,()=>{
            if (confirm(question+'\n'+local(doc,'title'))) return change(action,row);
          },'notice-'+action));
        }
        if (row.draft && row.published) command('restore',tr('Descartar cambios','Discard changes'),'discard',
          tr('¿Descartar los cambios del borrador?','Discard draft changes?'));
        if (row.published) command('archive',tr('Retirar','Withdraw'),'withdraw',
          row.draft?tr('¿Retirar la versión publicada y conservar solo el borrador?','Withdraw the published version and keep only the draft?'):
            tr('¿Pasar este aviso a borradores?','Move this notice to drafts?'));
        command('remove',tr('Eliminar','Delete'),'delete',tr('¿Eliminar el aviso y su borrador para siempre?','Permanently delete this notice and its draft?'));
        entry.append(actions);
        list.append(entry);
      }
      if (!list.childElementCount) list.append(element('p',tr('No hay avisos para mostrar.','No notices to display.')));
    }
    filter.onchange=draw;
    draw();
  }
  return {load,render,open,showError,
    get status(){return status},
    get active(){return status==='ready'?items:[]},
    reveal(doc){
      if (!matches(doc.audience)) { group=shift=''; render(); }
    }
  };
}
