import {placeholder} from './loading.js';
export function noticeEditor({board,element,tr,media,tool,screen,field,submit,feedback,canLeave,changed,backTo,dashboard,rpc}){
  const {load,name,local,priorities,audience,when,featured,select,meta}=board;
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
    desk.append(heading,placeholder(tr('Cargando…','Loading…')));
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
      const audienceBox=select(fields,'audience',tr('Destinatarios','Audience'),audience(doc?.audience),doc?.audience??'all');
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
            Object.fromEntries(audience(content.audience))[content.audience]+' · '+when(content))) return;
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
  return {open,showError,get active(){return board.active}};
}
