import {monday,addDays,weekday,changeCard,datedRows} from './dated.js';
import {today,dateLabel,lessonOrder} from './plan-public.js';

export function changesAdmin({element,tr,button,tool,screen,field,submit,feedback,canLeave,changed,
  backTo,dashboard,rpc,apply,select,filter}) {
  const name=()=>tr('Cambios por fecha','Dated changes');
  const main=()=>dashboard('schedule');
  const back=(fn,caption=tr('Volver','Back'))=>tool('back',caption,()=>{if (canLeave()) return fn()},'back-link');
  const local=row=>row['title_'+tr('es','en')];
  const describe=row=>groupLabel(row.group)+' · '+label('turn'+row.shift);
  const options=()=>[['cancel',tr('Suspender clase','Cancel lesson')],['replace',tr('Reemplazar docente, aula o materia','Change teacher, room or subject')],
    ['move',tr('Cambiar fecha u hora','Change date or time')]];
  async function open() {
    const state=await rpc({part:'changes',action:'read'});
    const base=(state.base??[]).slice().sort(lessonOrder);
    const slots=base.filter(r=>r.kind==='lesson');
    const original=c=>slots.find(r=>r.id===c.lesson);
    const drafts=state.draft!==null;
    const items=(state.draft??state.published).slice().sort((a,b)=>a.date.localeCompare(b.date));
    const panel=element('div','','plan-desk changes-desk');
    panel.append(back(main,tr('Horario semanal','Weekly timetable')));
    async function update(action,rows) {
      const data=await rpc({part:'changes',action,expected:state.revision,items:rows});
      if (action==='publish') apply({schedule:data.base,changes:data.published});
      changed(false);
      await open();
      feedback.textContent=action==='publish'?tr('Cambios publicados.','Changes published.'):
        action==='save'?tr('Borrador guardado. Solo lo ve la administración.','Draft saved. Only administrators can see it.'):
        tr('Borrador descartado.','Draft discarded.');
    }
    function record(item,edit=false) {
      const row=element('div','','change-record');
      row.append(element('small',describe(original(item))),changeCard(base,item,{element,tr,dateLabel}));
      if (edit) {
        row.append(tool('edit',tr('Editar','Edit'),()=>formFor(item),'change-edit'),
          tool('remove',tr('Quitar','Remove'),()=>{
            if (confirm(tr('¿Quitar este cambio del borrador? El horario se actualizará al publicar.',
              'Remove this change from the draft? The timetable will update on publication.')))
              return update('save',items.filter(c=>c.id!==item.id));
          },'change-remove'));
      }
      return row;
    }
    function review() {
      const area=element('div','','plan-review');
      area.append(back(open),element('p',tr('Se publicarán todos los cambios de este borrador. El horario semanal se mantiene.',
        'All changes in this draft will be published. The weekly timetable stays the same.'),'team-note'));
      const removed=state.published.filter(c=>!items.some(r=>r.id===c.id));
      const diff=items.filter(c=>!state.published.some(r=>JSON.stringify(c)===JSON.stringify(r)));
      for (const [entries,title] of [[diff,tr('Nuevos o modificados','New or changed')],[removed,tr('Cambios que se retirarán','Changes to withdraw')]]) {
        if (!entries.length) continue;
        area.append(element('h3',title));
        for (const item of entries) {
          const row=record(item);
          if (item.action==='replace') row.append(element('p',item['title_'+tr('en','es')]));
          area.append(row);
        }
      }
      if (!diff.length && !removed.length) area.append(element('p',tr('No hay diferencias.','No differences.')));
      area.append(tool('check',tr('Publicar cambios','Publish changes'),()=>update('publish'),'btn primary change-confirm'));
      screen(tr('Revisar cambios','Review changes'),area);
      backTo(open);
    }
    const commands=element('div','','plan-commands');
    if (slots.length) commands.append(tool('add',tr('Nuevo cambio','New change'),()=>formFor(),'btn primary change-new'));
    if (drafts) commands.append(tool('eye',tr('Revisar y publicar','Review and publish'),review,'btn secondary change-review'),
      button(tr('Descartar borrador','Discard draft'),()=>{
        if (confirm(tr('¿Descartar el borrador de cambios por fecha?','Discard the dated changes draft?'))) return update('discard');
      },'text-link change-discard'));
    panel.append(element('p',slots.length?tr('Elegí una clase del horario publicado. Los cambios se aplican solo en las fechas indicadas.',
      'Choose a lesson from the published timetable. Changes apply only on the specified dates.'):
      tr('Publicá primero un horario semanal con clases.','Publish a weekly timetable with lessons first.')),commands);
    if (items.length || drafts) panel.append(element('h3',drafts?tr('Borrador compartido','Shared draft'):tr('Publicados','Published')));
    if (!items.length && slots.length) panel.append(element('p',tr('No hay cambios por fecha.','No dated changes.'),'empty-line'));
    const past=element('details','','plan-examples');
    past.append(element('summary',tr('Fechas anteriores','Past dates')));
    const weekStart=monday(today());
    for (const c of items) {
      const host=c.date<weekStart && c.target<weekStart?past:panel;
      host.append(record(c,true));
    }
    if (past.childElementCount>1) panel.append(past);
    screen(name(),panel);
    backTo(main);

    function formFor(item) {
      const first=item?original(item):slots.find(r=>r.group===filter.group && r.shift===filter.shift && r.day===filter.day)
        || slots.find(r=>r.group===filter.group && r.shift===filter.shift) || slots[0];
      const startDate=item?.date||addDays(today(),(Number(first.day)-weekday(today())+7)%7);
      const form=element('form','','plan-form change-form');
      const fields=element('div','','plan-fields');
      const group=select(fields,'group',label('group'),[...new Set(slots.map(r=>r.group))].map(g=>[g,groupLabel(g)]),first.group);
      const turn=select(fields,'shift',label('shift'),[],first.shift);
      function dateInput(host,key,caption,value) {
        const input=field(host,key,caption,'date',value);
        input.min='2000-01-01';
        input.max='2099-12-31';
        return input;
      }
      const date=dateInput(fields,'date',tr('Fecha original','Original date'),startDate);
      const pick=select(fields,'lesson',tr('Clase publicada','Published lesson'),[],first.id);
      const detail=element('p','','change-source');
      const mode=select(fields,'action',tr('Cambio','Change'),options(),item?.action||'cancel');
      fields.insertBefore(detail,mode.parentNode);
      const move=element('div','','plan-fields');
      const target=dateInput(move,'target',tr('Nueva fecha','New date'),startDate);
      const start=field(move,'start',tr('Desde','Starts'),'time');
      const end=field(move,'end',tr('Hasta','Ends'),'time');
      const replace=element('div','','plan-fields');
      const replacements={};
      for (const [key,caption,max] of [['teacher',label('thTeacher'),80],['room',label('thRoom'),40],
        ['title_es',label('thSubject')+' · ES',120],['title_en',label('thSubject')+' · EN',120]]) {
        const node=field(replace,key,caption);
        node.required=key.startsWith('title');
        node.maxLength=max;
        replacements[key]=node;
      }
      const note=element('p','','team-note');
      note.setAttribute('role','alert');
      note.hidden=true;
      const invalid=msg=>{note.hidden=false;note.textContent=msg;note.scrollIntoView({block:'nearest'})};
      form.append(back(open),fields,move,replace,note);
      const chosen=()=>slots.find(r=>r.id===pick.value);
      function modeChanged() {
        move.hidden=!chosen()||mode.value!=='move';
        replace.hidden=!chosen()||mode.value!=='replace';
        for (const host of [move,replace]) for (const node of host.querySelectorAll('input')) node.disabled=host.hidden;
        form.querySelector('[type=submit]').disabled=!chosen();
      }
      function fill() {
        const row=chosen();
        modeChanged();
        if (!row) {
          detail.textContent=tr('No hay clases ese día. Elegí otra fecha.','No lessons on this day. Choose another date.');
          return;
        }
        detail.textContent=[label('days')[row.day],row.teacher,row.room&&label('thRoom')+' '+row.room].filter(Boolean).join(' · ');
        const data=item?.lesson===row.id && item.date===date.value?item:row;
        target.value=data.target||date.value;
        start.value=data.start;
        end.value=data.end;
        for (const key in replacements) replacements[key].value=data[key];
      }
      function optionsForDay() {
        const available=slots.filter(r=>r.group===group.value && r.shift===turn.value && Number(r.day)===weekday(date.value));
        pick.replaceChildren(...available.map(r=>new Option(r.start+'–'+r.end+' · '+local(r),r.id)));
        if (available.includes(first)) pick.value=first.id;
        fill();
      }
      function optionsForGroup() {
        const previous=turn.value||first.shift;
        const available=[...new Set(slots.filter(r=>r.group===group.value).map(r=>r.shift))];
        turn.replaceChildren(...available.map(id=>new Option(label('turn'+id),id)));
        if (available.includes(previous)) turn.value=previous;
        optionsForDay();
      }
      form.oninput=()=>{note.hidden=true;changed(true)};
      group.onchange=optionsForGroup;
      turn.onchange=date.onchange=optionsForDay;
      pick.onchange=fill;
      mode.onchange=modeChanged;
      submit(form,tr('Guardar borrador','Save draft'),async()=>{
        const row=chosen();
        if (!row || weekday(date.value)!==Number(row.day)) return invalid(tr('Elegí una clase.','Choose a lesson.'));
        const action=mode.value;
        const data={id:item?.id||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),
          lesson:row.id,date:date.value,action,target:date.value,start:row.start,end:row.end};
        for (const key in replacements) data[key]=action==='replace'?replacements[key].value.trim():row[key];
        const others=items.filter(c=>c.id!==item?.id);
        if (others.some(c=>c.date===data.date && c.lesson===row.id))
          return invalid(tr('Ya hay un cambio para esta clase y fecha. Editá el existente.','A change already exists for this lesson and date. Edit that change.'));
        if (action==='move') {
          Object.assign(data,{target:target.value,start:start.value,end:end.value});
          if (weekday(data.target)>4 || data.start>=data.end)
            return invalid(tr('Elegí un día de lunes a viernes y un horario válido.','Choose a weekday and a valid time range.'));
          if (data.target===data.date && data.start===row.start && data.end===row.end)
            return invalid(tr('Modificá la fecha o el horario.','Change the date or time.'));
        }
        if (action==='replace' && (!data.title_es || !data.title_en || Object.keys(replacements).every(k=>data[k]===row[k])))
          return invalid(tr('Modificá al menos un dato y completá ambos idiomas.','Change at least one field and fill in both languages.'));
        const proposed=[...others,data];
        for (const d of new Set([data.date,data.target,item?.date].filter(Boolean))) {
          const day=datedRows(base,proposed,d).filter(r=>r.group===row.group && r.shift===row.shift);
          if (day.some((r,i)=>i && r.start<day[i-1].end)) return invalid(tr('Se superpone con otra clase o recreo.','Overlaps another lesson or break.'));
        }
        await update('save',proposed);
      },button(tr('Cancelar','Cancel'),()=>{if (canLeave()) return open()}));
      optionsForGroup();
      screen(item?tr('Editar cambio','Edit change'):tr('Nuevo cambio','New change'),form);
      backTo(()=>{if (canLeave()) return open()});
    }
  }
  return {open,name};
}
