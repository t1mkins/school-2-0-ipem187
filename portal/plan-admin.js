import {placeholder} from './loading.js';
import {topics} from './faq.js';
import {examGroup,examGroups,examShift,newId,duplicate,parseBatch,past} from './exams.js';
import {today,dateLabel,eventOrder,lessonOrder} from './plan-public.js';

export function planAdmin({element,icon,tr,button,tool,screen,field,submit,feedback,canLeave,
  changed,backTo,dashboard,rpc,apply}) {
  const names=()=>({calendar:tr('Calendario','Calendar'),schedule:tr('Horarios','Timetable'),exams:tr('Exámenes','Exams'),avisos:tr('Avisos','Notices'),faq:tr('Preguntas frecuentes','Frequently asked questions')});
  const current=(item,key)=>item[key+'_'+tr('es','en')];
  const subName=id=>tr('Grupo ','Group ')+id;
  const sameClass=(a,b)=>a.group===b.group && a.shift===b.shift;
  const filter={group:'1A',shift:'M',day:'0'};
  const groups=()=>classes.map(id=>[id,groupLabel(id)]);
  function shiftChoices(group,exam=false){
    const turns=classTurns(group);
    if(exam && turns.length===2)turns.unshift('*');
    return turns.map(id=>[id,examShift(id,tr)]);
  }
  function updateShift(pick,group,exam=false){
    const selected=pick.value;
    const choices=shiftChoices(group,exam);
    pick.replaceChildren(...choices.map(([value,text])=>new Option(text,value)));
    if(choices.some(([id])=>id===selected))pick.value=selected;
    pick.disabled=choices.length===1;
    return pick.value;
  }
  const days=()=>label('days').map((day,i)=>[String(i),day]);
  function select(host,key,caption,options,value) {
    const wrap=element('label',caption);
    const node=element('select');
    node.name=key;
    for (const [id,name] of options) node.add(new Option(name,id));
    node.value=value;
    wrap.append(node);
    host.append(wrap);
    return node;
  }
  async function open(part,intent) {
    const calendar=part==='calendar';
    const exams=part==='exams';
    const weekly=part==='schedule';
    const faq=part==='faq';
    const categories=topics(tr);
    const keys=Object.keys(categories);
    const order=faq?((a,b)=>keys.indexOf(a.category)-keys.indexOf(b.category)):weekly?lessonOrder:eventOrder;
    const reload=()=>dashboard(part);
    const [addText,editText,publishText,emptyText]={
      faq:[tr('Nueva pregunta','New question'),tr('Editar pregunta','Edit question'),
        tr('Publicar preguntas','Publish questions'),tr('Todavía no hay preguntas.','No questions yet.')],
      exams:[tr('Nueva mesa','New exam'),tr('Editar mesa','Edit exam'),
        tr('Publicar mesas','Publish exams'),tr('No hay próximas mesas.','No upcoming exams.')],
      calendar:[tr('Nuevo evento','New event'),tr('Editar evento','Edit event'),
        tr('Publicar calendario','Publish calendar'),tr('Todavía no hay eventos.','No events yet.')],
      schedule:[tr('Agregar bloque','Add period'),tr('Editar bloque','Edit period'),
        tr('Publicar horarios','Publish timetable'),tr('No hay bloques para este día y turno.','No periods for this day and shift.')]
    }[part];
    const back=()=>dashboard(faq?'content':'academic');
    const parent=()=>tool('back',faq?tr('Contenido','Content'):tr('Académico','Academic'),back,'back-link');
    const header=element('div','','list-heading');
    header.append(element('h2',names()[part]),tool('reload',tr('Actualizar','Refresh'),reload));
    screen('',parent(),header,placeholder(tr('Cargando…','Loading…')));
    const state=await rpc({part,action:'read'});
    const rows=(state.draft??state.published??[]).slice().sort(order);
    if(!classes.includes(filter.group))filter.group=filter.group[0]+'A';
    filter.shift=classShifts.get(filter.group)||filter.shift;
    const hasDraft=state.draft!==null;
    const panel=element('div','','plan-desk');

    const backLink=()=>tool('back',tr('Volver','Back'),()=>{if (canLeave()) return reload()},'back-link');
    async function update(action,items) {
      const result=await rpc({part,action,expected:state.revision,items});
      if (action==='publish') apply({[part]:result.published});
      if (action==='save' && weekly && items.length) {
        const last=items[items.length-1];
        if (items.length>=rows.length) for (const key of Object.keys(filter)) filter[key]=last[key];
      }
      changed(false);
      await reload();
      feedback.textContent=action==='publish'?tr('Cambios publicados.','Changes published.'):
        action==='discard'?tr('Borrador descartado.','Draft discarded.'):
        tr('Borrador guardado. Aún no está publicado.','Draft saved. Not yet published.');
    }
    function details(item) {
      if (faq) return categories[item.category];
      if (exams) return [dateLabel(item.date,{dateStyle:'medium'}),item.time,
        examGroup(item.group),examShift(item.shift,tr)].join(' · ');
      const lines=calendar?[dateLabel(item.date,{dateStyle:'medium'}),item.time]:
        [groupLabel(item.group),label('turn'+item.shift),label('days')[item.day],item.start+'–'+item.end];
      if (item.kind==='contraturno') lines.push(label('contraturno')+' · '+subName(item.subgroup));
      return lines.filter(Boolean).join(' · ');
    }
    function record(item,example=false) {
      const line=element('div','','plan-item');
      const copy=element('div');
      copy.append(element('small',details(item)),element('h3',current(item,'title')));
      const desc=calendar || faq?current(item,'detail'):[item.room && label('thRoom')+' '+item.room,item.teacher].filter(Boolean).join(' · ');
      if (desc) copy.append(element('p',desc));
      const edit=tool(example?'add':'edit',example?tr('Usar','Use'):tr('Editar','Edit'),()=>formFor(item,example),'plan-edit');
      edit.setAttribute('aria-label',edit.textContent+' · '+current(item,'title'));
      line.append(copy,edit);
      return line;
    }
    function review() {
      const box=element('section','','plan-review');
      const before=state.published??[];
      // Review the entire shared draft, including changes outside the active filters.
      const diff=rows.filter(item=>!before.some(old=>old.id===item.id && JSON.stringify(old)===JSON.stringify(item)));
      const removed=before.filter(old=>!rows.some(r=>r.id===old.id));
      box.append(backLink(),element('p',tr('Se publicará la sección completa. Total de registros: ',
        'This publishes the whole section. Total records: ')+rows.length,'team-note'));
      for (const [list,caption] of [[diff,tr('Nuevos o modificados','New or changed')],[removed,tr('Se quitarán','Will be removed')]]) {
        if (!list.length) continue;
        box.append(element('h3',caption));
        for (const item of list) {
          const line=record(item);
          line.lastElementChild.remove();
          const other=tr('en','es');
          line.firstElementChild.append(element('p',[item['title_'+other],item['detail_'+other]].filter(Boolean).join(' · ')));
          box.append(line);
        }
      }
      const incomplete=rows.find(a=>a.kind==='contraturno' && !rows.some(b=>
        sameClass(a,b) && b.kind==='contraturno' && b.subgroup!==a.subgroup));
      if (incomplete) {
        const missing=incomplete.subgroup==='1'?'2':'1';
        const message=element('p',groupLabel(incomplete.group)+' · '+label('turn'+incomplete.shift)+' · '+
          tr('Falta el segundo grupo de Contraturno. Agregalo antes de publicar.',
             'The other off-shift group is missing. Add it before publishing.'),'team-note');
        message.setAttribute('role','alert');
        const add=tool('add',tr('Agregar ','Add ')+subName(missing),()=>formFor({
          group:incomplete.group,shift:incomplete.shift,day:incomplete.day,kind:'contraturno',subgroup:missing,
          start:incomplete.start,end:incomplete.end
        }),'btn primary plan-pair');
        if(hidden(incomplete)){
          message.textContent=groupLabel(incomplete.group)+' · '+tr(
            'Habilitá el turno y la división para completar el par de Contraturno antes de publicar.',
            'Enable the shift and division to complete the off-shift pair before publishing.');
          box.prepend(message);
        }else box.prepend(message,add);
      } else box.append(tool('check',publishText,()=>update('publish'),'btn primary plan-confirm'));
      screen(tr('Revisar cambios','Review changes'),box);
      backTo(reload);
    }
    const commands=element('div','','plan-commands');
    commands.append(tool('add',addText,()=>formFor(),'btn primary plan-new'));
    if (exams) commands.append(tool('add',tr('Cargar varias','Add multiple'),bulk,'btn secondary exam-batch'));
    if (hasDraft) {
      commands.append(tool('eye',tr('Revisar y publicar','Review and publish'),review,'btn secondary plan-review-link'),
        button(tr('Descartar borrador','Discard draft'),()=>{
          if (confirm(tr('¿Descartar todos los cambios de esta sección?','Discard all changes in this section?'))) return update('discard');
        },'text-link plan-discard'));
    }
    const count=hasDraft?tr('Borrador compartido','Shared draft'):state.published?tr('Publicado','Published'):tr('Sin publicar','Unpublished');
    panel.append(header,element('p',count+' · '+rows.length+' '+tr('registros','records'),'plan-count'),commands);
    // Keep the complete rows array for saves, otherwise hiding B would erase its lessons.
    const hidden=item=>(weekly||exams) && !fitsClass(item);
    if(rows.some(hidden))panel.append(element('p',tr(
      'Se conservan los registros ocultos. Para editarlos, habilitá el turno y la división en Configuración.',
      'Hidden records are kept. Enable the shift and division in Settings to edit them.'),'team-note'));
    let archive=false;
    const matches=item=>exams?past(item)===archive:!weekly || Object.keys(filter).every(key=>filter[key]===item[key]);
    const list=element('div','','plan-list');
    const samples=element('details','','plan-examples');
    function draw() {
      const visible=rows.filter(item=>!hidden(item) && matches(item));
      if (archive) visible.reverse();
      list.replaceChildren(...visible.map(item=>record(item)));
      if (!visible.length) list.append(element('p',archive?
        tr('No hay mesas anteriores.','No past exams.'):emptyText,'empty-line'));
      if (faq || exams || state.published!==null) return;
      samples.replaceChildren(element('summary',tr('Usar un ejemplo como base','Start with a sample')));
      samples.append(element('p',tr('Verificá cada dato. Solo se guardan los registros que elijas.',
        'Check all details. Only records you choose will be saved.')));
      const examples=calendar?events.map(e=>({
        date:'2027-03-'+e.day,time:'',title_es:translations.es[e.title],title_en:translations.en[e.title],
        detail_es:translations.es[e.title+'Detail'],detail_en:translations.en[e.title+'Detail']
      })):buildDemoSchedule().filter(r=>matches({...r,day:String(r.day)})).map(r=>({
        ...filter,start:r.time.slice(0,5),end:r.time.slice(-5),room:String(r.room||''),teacher:'',
        kind:r.subject?'lesson':'break',title_es:r.subject?subjects[r.subject][0]:'Recreo',
        title_en:r.subject?subjects[r.subject][1]:'Break'
      }));
      for (const example of examples) samples.append(record(example,true));
    }
    if (exams) {
      const tabs=element('div','','exam-tabs');
      for (const [flag,title] of [[false,tr('Próximas','Upcoming')],[true,tr('Archivo','Archive')]]) {
        const tab=button(title,()=>{
          archive=flag;
          for (const b of tabs.children) b.setAttribute('aria-pressed',String(b===tab));
          draw();
        },'btn');
        tab.setAttribute('aria-pressed',String(!flag));
        tabs.append(tab);
      }
      panel.append(tabs);
    }
    if (weekly) {
      const filters=element('div','','plan-filters');
      for (const [key,caption,options] of [['group',label('group'),groups()],['shift',label('shift'),shiftChoices(filter.group)],['day',label('thDay'),days()]]) {
        const pick=select(filters,key,caption,options,filter[key]);
        if(key==='shift')pick.disabled=options.length===1;
        pick.onchange=()=>{
          filter[key]=pick.value;
          if(key==='group')filter.shift=updateShift(filters.querySelector('[name=shift]'),pick.value);
          draw();
        };
      }
      panel.append(filters);
    }
    panel.append(list);
    if (faq && state.published===null && hasDraft) {
      panel.insertBefore(element('p',tr('Revisá los textos en ambos idiomas. Las preguntas se verán en el portal cuando las publiques.',
        'Check both translations. Questions appear on the portal once published.'),'team-note'),list);
    }
    if (!faq && !exams && state.published===null) {
      panel.append(element('p',tr('La primera publicación reemplaza todos los ejemplos de esta sección.',
        'The first publication replaces all examples in this section.'),'team-note'),samples);
    }
    draw();
    screen('',parent(),panel);
    backTo(back);
    if (intent===true) formFor();
    if (intent?.id) {
      const target=rows.find(row=>row.id===intent.id && !hidden(row));
      if (target) {
        if (weekly) for (const key of Object.keys(filter)) filter[key]=target[key];
        formFor(target);
      }
      else feedback.textContent=tr('El registro cambió. Revisá la lista.','The record changed. Check the list.');
    }

    function bulk() {
      const form=element('form','','plan-form exam-bulk');
      form.append(backLink(),element('p',tr(
        'Pegá filas de una planilla, sin encabezado. Separá las columnas con tabulaciones o punto y coma.',
        'Paste spreadsheet rows without a header. Use tabs or semicolons between columns.')),
        element('p',tr('Fecha; Hora; Curso; Turno; Materia ES; Materia EN; Aula; Docentes',
          'Date; Time; Class; Shift; Subject ES; Subject EN; Room; Teachers'),'team-note'),
        element('p',tr('Curso 1–6 con división A o B opcional. M mañana, T tarde, * ambos. Aula y docentes opcionales.',
          'Years 1–6 with optional A or B. M morning, T afternoon, * both. Room and teachers optional.')));
      const lines=field(form,'batch',tr('Filas','Rows'),'textarea');
      lines.placeholder='2027-03-12;08:30;2A;M;Historia;History;12;'+tr('Docente','Teacher');
      lines.maxLength=250000;
      const note=element('p','','team-note');
      note.setAttribute('role','alert');
      note.hidden=true;
      form.append(note);
      form.oninput=()=>{changed(true);note.hidden=true};
      submit(form,tr('Agregar al borrador','Add to draft'),()=>{
        let batch;
        try {batch=parseBatch(lines.value,rows,tr)}
        catch (error) {note.textContent=error.message;note.hidden=false;return}
        return update('save',[...rows,...batch]);
      },button(tr('Cancelar','Cancel'),()=>{if (canLeave()) return reload()}));
      screen(tr('Cargar varias mesas','Add multiple exams'),form);
      backTo(()=>{if (canLeave()) return reload()});
    }

    function formFor(item={},example=false) {
      const form=element('form','','plan-form');
      const head=element('div','','plan-fields');
      const edit=!!item.id;
      form.append(backLink(),head);
      const inputs={};
      function input(key,name,type='text',optional=false,max=120) {
        const f=field(head,key,name,type,item[key]??'');
        f.required=!optional;
        if (type==='text' || type==='textarea') f.maxLength=max;
        return inputs[key]=f;
      }
      if (faq) {
        head.classList.add('faq-fields');
        inputs.category=select(head,'category',tr('Categoría','Category'),Object.entries(categories),item.category??'schedule');
        for (const locale of ['es','en']) {
          const suffix=' · '+locale.toUpperCase();
          input('title_'+locale,tr('Pregunta','Question')+suffix,'text',false,180).lang=locale;
          input('detail_'+locale,tr('Respuesta','Answer')+suffix,'textarea',false,1500).lang=locale;
        }
      } else if (!weekly) {
        const date=input('date',tr('Fecha','Date'),'date');
        date.min='2000-01-01';
        date.max='2099-12-31';
        if (!date.value) date.value=today();
        if (exams) {
          input('time',tr('Hora de Córdoba','Córdoba time'),'time');
          inputs.group=select(head,'group',label('group'),examGroups(),item.group??'1');
          inputs.shift=select(head,'shift',label('shift'),['*','M','T'].map(k=>[k,examShift(k,tr)]),item.shift??'*');
          inputs.group.onchange=()=>updateShift(inputs.shift,inputs.group.value,true);
          inputs.group.onchange();
          input('room',tr('Aula (opcional)','Room (optional)'),'text',true,40);
          input('teacher',tr('Docentes (opcional)','Teachers (optional)'),'text',true,160);
        } else input('time',tr('Hora de Córdoba (opcional)','Córdoba time (optional)'),'time',true);
      } else {
        for (const [key,name,choices] of [['group',label('group'),groups()],['shift',label('shift'),shiftChoices(item.group??filter.group)],
          ['day',label('thDay'),days()],['kind',tr('Tipo','Type'),[['lesson',tr('Clase','Lesson')],['break',label('break')],
            ['contraturno',label('contraturno')],['pe',label('pe')]]]]) {
          inputs[key]=select(head,key,name,choices,item[key]??filter[key]??'lesson');
        }
        inputs.subgroup=select(head,'subgroup',tr('Grupo de contraturno','Off-shift group'),[], '');
        input('start',tr('Desde','Starts'),'time');
        input('end',tr('Hasta','Ends'),'time');
        input('room',label('thRoom'),'text',true,40);
        input('teacher',label('thTeacher'),'text',true,80);
      }
      if (!faq) for (const lang of ['es','en']) {
        const suffix=lang==='es'?' · ES':' · EN';
        input('title_'+lang,(calendar?tr('Título','Title'):label('thSubject'))+suffix).lang=lang;
      }
      if (calendar) {
        for (const lang of ['es','en']) input('detail_'+lang,tr('Descripción','Description')+' · '+lang.toUpperCase(),
          'textarea',true,1600).lang=lang;
      } else if (weekly) {
        const {group,shift,kind,subgroup,title_es,title_en}=inputs;
        const guidance=element('p','','period-hint');
        subgroup.parentNode.after(guidance);
        const option=kind.querySelector('[value=contraturno]');
        const names=new Map();
        const currentClass=()=>({group:group.value,shift:shift.value});
        const alternatives=()=>rows.filter(r=>r.kind==='contraturno' && sameClass(r,currentClass()));
        let previous;
        function configure(event) {
          if(!event || event.target===group)updateShift(shift,group.value);
          const eligible=/^[56]/.test(group.value);
          option.disabled=option.hidden=!eligible;
          if (!eligible && kind.value==='contraturno') kind.value='lesson';
          const split=kind.value==='contraturno';
          const sport=kind.value==='pe';
          const pause=kind.value==='break';
          subgroup.parentNode.hidden=!split;
          if (split && event?.target!==subgroup) {
            const known=alternatives();
            const selected=!event && item.subgroup ? item.subgroup :
              (known.some(r=>r.subgroup==='1') && !known.some(r=>r.subgroup==='2')?'2':'1');
            subgroup.replaceChildren();
            for (const id of ['1','2']) {
              const row=known.find(r=>r.subgroup===id);
              subgroup.add(new Option(subName(id)+(row?' · '+current(row,'title'):''),id));
            }
            subgroup.value=selected;
          }
          const another=split && alternatives().find(r=>r.subgroup===subgroup.value && r.id!==item.id);
          const scope=split?group.value+shift.value+subgroup.value:kind.value;
          if (previous && previous!==scope) {
            names.set(previous,[title_es.value,title_en.value]);
            const row=split && alternatives().find(r=>r.subgroup===subgroup.value);
            [title_es.value,title_en.value]=names.get(scope) || (row?[row.title_es,row.title_en]:['','']);
          }
          previous=scope;
          for (const field of [title_es,title_en]) {
            field.parentNode.hidden=pause || sport;
            field.required=!pause && !sport;
          }
          for (const field of [inputs.room,inputs.teacher]) field.parentNode.hidden=pause;
          guidance.hidden=!split && !sport;
          guidance.textContent=sport?tr('Elegí el turno habitual del curso y la hora real de Educación Física. Participa todo el curso.',
            'Choose the regular class shift and the actual PE time. The whole class attends.'):
            tr('Usá el turno habitual del curso. Los grupos 1 y 2 pueden coincidir en horario.',
              'Use the regular class shift. Groups 1 and 2 can meet at the same time.')+
            (another?tr(' Al cambiar el nombre se actualizan todos los bloques de este grupo.',
              ' Renaming this subject updates every period for this group.'):'');
        }
        for (const field of [kind,group,shift,subgroup]) field.onchange=configure;
        configure();
      }
      const note=element('p','','team-note');
      note.setAttribute('role','alert');
      note.hidden=true;
      form.append(note);
      form.oninput=()=>{note.hidden=true;changed(true)};
      function invalid(text) {
        note.textContent=text;
        note.hidden=false;
        note.scrollIntoView({block:'nearest'});
      }
      submit(form,tr('Guardar borrador','Save draft'),()=>{
        const row=Object.fromEntries(Object.entries(inputs).map(([key,node])=>[key,node.value.trim()]));
        row.id=item.id || newId();
        if(hidden(row))return invalid(tr('Revisá el curso y el turno en Configuración.','Check the class and shift in Settings.'));
        if (row.kind!=='contraturno') delete row.subgroup;
        if (row.kind==='pe') Object.assign(row,{title_es:'Educación Física',title_en:'Physical Education'});
        if (row.kind==='break') Object.assign(row,{title_es:'Recreo',title_en:'Break',teacher:'',room:''});
        if (!row.title_es || !row.title_en) return invalid(tr('Completá ambos idiomas.','Complete both languages.'));
        if (calendar && !!row.detail_es!==!!row.detail_en) return invalid(tr('Escribí la descripción en ambos idiomas o dejá las dos en blanco.',
          'Enter both translations of the description or leave both blank.'));
        let others=rows.filter(r=>r.id!==item.id);
        if (faq) {
          if (!row.detail_es || !row.detail_en) return invalid(tr('Completá las dos respuestas.','Complete both answers.'));
          if (others.length>=100) return invalid(tr('Máximo de 100 preguntas.','Maximum of 100 questions.'));
          if (others.some(r=>['title_es','title_en'].some(k=>r[k].trim().toLowerCase()===row[k].toLowerCase())))
            return invalid(tr('Ya existe esa pregunta.','That question already exists.'));
          if (edit) return update('save',rows.map(r=>r.id===item.id?row:r));
        }
        if (exams && others.some(r=>duplicate(r,row))) return invalid(tr('La mesa está repetida.','Duplicate exam.'));
        if (weekly) {
          if (row.start>=row.end) return invalid(tr('La hora final debe ser posterior al inicio.','End time must be after start time.'));
          const split=row.kind==='contraturno';
          const parallel=r=>split && r.kind==='contraturno' && r.subgroup!==row.subgroup;
          if (split && others.some(r=>sameClass(row,r) && parallel(r) && ['title_es','title_en'].some(
            key=>r[key].trim().toLowerCase()===row[key].toLowerCase()))) {
            return invalid(tr('Cada grupo necesita una materia distinta en ambos idiomas.',
              'Use different subject names for the two groups in both languages.'));
          }
          const clash=others.find(r=>sameClass(row,r) && r.day===row.day && !parallel(r) && r.start<row.end && r.end>row.start);
          if (clash) return invalid(tr('Se superpone con ','Overlaps with ')+current(clash,'title')+' · '+clash.start+'–'+clash.end);
          if (split) others=others.map(r=>sameClass(row,r) && r.kind==='contraturno' && r.subgroup===row.subgroup?
            {...r,title_es:row.title_es,title_en:row.title_en}:r);
        }
        return update('save',[...others,row]);
      },button(tr('Cancelar','Cancel'),()=>{if (canLeave()) return reload()}));
      if (edit) form.append(tool('remove',tr('Quitar del borrador','Remove from draft'),()=>{
        if (confirm(tr('¿Quitar este registro? El cambio se verá al publicar.','Remove this record? The change takes effect on publication.')))
          return update('save',rows.filter(r=>r.id!==item.id));
      },'plan-remove'));
      screen(edit?editText:addText,form);
      if (example) changed(true);
      backTo(()=>{if (canLeave()) return reload()});
    }
  }
  return {open,names};
}
