import {dateLabel,schoolClock} from './plan-public.js';

// This is a browser preference, independent of staff authentication.
export function myCourse({element,icon,tr,projectUrl}) {
  const key='ipem187-'+new URL(projectUrl).hostname+'-course';
  const valid=value=>classes.includes(value?.group) && ['M','T'].includes(value.shift);
  let saved=null,temporary=false;
  try {
    const value=JSON.parse(localStorage.getItem(key));
    if (valid(value)) saved=value;
  } catch { /* The picker still works without storage. */ }

  timetableChoice=saved;
  const hero=document.querySelector('#home .hero');
  const book=hero.querySelector('.planner');
  const intro=element('div','','course-intro');
  const summary=element('div','','course-summary');
  const sheet=element('div','','course-sheet');
  const manage=element('button');
  manage.type='button';
  manage.setAttribute('aria-haspopup','dialog');
  const actions=hero.querySelector('.actions');
  const events=byId('agenda').closest('section');
  const news=byId('home').querySelector('.feed').closest('section');
  const list=element('div','','course-list');
  const header=element('div','','course-date');
  const link=element('a','','text-link');
  link.href='#schedule';
  sheet.append(header,list,link);
  const week=element('a','','btn primary');
  week.href='#schedule';
  week.onclick=()=>useSchedule('all');
  intro.append(summary,week);
  book.before(intro);
  book.append(sheet);
  const modal=element('dialog','','course-picker');
  modal.setAttribute('aria-labelledby','course-title');
  document.body.append(modal);
  const name=()=>tr('Mi curso','My class');
  const subject=row=>row.published?row['title_'+lang]:subjectLabel(row);
  const room=row=>row.published?(row.room?label('thRoom')+' '+row.room:''):roomLabel(row);
  let source='loading',onChange=()=>{},timer,refreshChoices;
  const selection=()=>saved && classSubjects(saved.group,saved.shift).find(row=>row.subgroup===saved.subgroup);

  function useSchedule(day) {
    if (!saved) return;
    byId('classSelect').value=saved.group;
    byId('daySelect').value=day;
    shift=saved.shift;
    byId('subgroupSelect').dataset.scope='';
    view=day==='all'?'week':'detail';
    renderSchedule();
  }
  function save(value) {
    saved=timetableChoice=value;
    temporary=false;
    try {
      if (value) localStorage.setItem(key,JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch { temporary=true; }
    modal.close();
    if (saved) useSchedule('all');
    else {
      byId('subgroupSelect').dataset.scope='';
      renderSchedule();
      renderPreview();
    }
    render();
    onChange();
    manage.focus({preventScroll:true});
  }
  function open() {
    const form=element('form');
    const head=element('div','','course-head');
    const title=element('h2',name());
    title.id='course-title';
    const close=element('button','×');
    close.type='button';
    close.setAttribute('aria-label',tr('Cerrar','Close'));
    close.onclick=()=>modal.close();
    head.append(title,close);
    const initial=saved || {group:byId('classSelect').value,shift};
    function choices(field,caption,values,selected) {
      const set=element('fieldset');
      set.append(element('legend',caption));
      const options=element('div','','course-options');
      for (const [value,text] of values) {
        const option=element('label');
        const input=element('input');
        input.type='radio';
        input.name=field;
        input.value=value;
        input.checked=value===selected;
        option.append(input,element('span',text));
        options.append(option);
      }
      set.append(options);
      form.append(set);
      return set;
    }
    const unique=index=>[...new Set(classes.map(id=>id[index]))];
    choices('year',tr('Año','Year'),unique(0).map(y=>[y,y+tr('°','')]),initial.group[0]);
    choices('division',tr('División','Group'),unique(1).map(d=>[d,d]),initial.group[1]);
    choices('shift',tr('Turno','Shift'),['M','T'].map(s=>[s,label('turn'+s)]),initial.shift);
    const help=element('p',tr('Guardamos tu elección en este navegador. Podés cambiarla cuando quieras.',
      'Your choice is saved in this browser. You can change it anytime.'));
    const confirm=element('button',tr('Guardar mi curso','Save my class'),'btn primary');
    confirm.prepend(icon('check'));
    const clear=element('button',saved?tr('Quitar mi curso','Remove my class'):
      tr('Seguir sin elegir','Continue without choosing'),'text-link');
    clear.type='button';
    clear.onclick=()=>saved?save(null):modal.close();
    const extra=element('div','','course-subgroups');
    form.append(extra,help,confirm,clear);
    const chosen=new Map();
    if (saved?.subgroup) chosen.set(saved.group+saved.shift,saved.subgroup);
    refreshChoices=()=>{
      const data=new FormData(form);
      const group=data.get('year')+data.get('division');
      const turn=data.get('shift');
      const pair=classSubjects(group,turn);
      extra.replaceChildren();
      if (pair.length!==2) return;
      const set=choices('subgroup',label('contraturno'),pair.map(row=>[row.subgroup,subject(row)]),chosen.get(group+turn));
      for (const radio of set.querySelectorAll('input')) {
        radio.required=true;
        radio.onchange=()=>chosen.set(group+turn,radio.value);
      }
      extra.append(set);
    };
    form.onchange=e=>{if (e.target.name!=='subgroup') refreshChoices()};
    refreshChoices();
    form.onsubmit=e=>{
      e.preventDefault();
      const data=new FormData(form);
      const value={group:data.get('year')+data.get('division'),shift:data.get('shift')};
      if (data.has('subgroup')) value.subgroup=data.get('subgroup');
      else if (saved?.subgroup && saved.group===value.group && saved.shift===value.shift && source!=='published') {
        value.subgroup=saved.subgroup;
      }
      if (valid(value)) save(value);
    };
    modal.replaceChildren(head,form);
    modal.showModal();
    form.querySelector('input:checked').focus({preventScroll:true});
  }
  manage.onclick=open;

  function render() {
    const active=!!saved;
    hero.classList.toggle('has-course',active);
    if (active) news.before(events);
    else news.after(events);
    hero.querySelector('.hero-copy').hidden=active;
    sheet.hidden=intro.hidden=!active;
    book.setAttribute('aria-labelledby',active?'course-day':'previewTitle');
    manage.className=active?'course-edit text-link':'btn secondary course-choose';
    if (active) {
      const selected=selection();
      manage.replaceChildren(name()+' · '+groupLabel(saved.group)+' · '+label('turn'+saved.shift)+
        (selected?' · '+subject(selected):''),icon('edit'));
      intro.prepend(manage);
      week.replaceChildren(tr('Ver mi semana','View my week'),icon('arrow'));
    } else {
      manage.replaceChildren(icon('schedule'),name());
      actions.append(manage);
    }
    clearTimeout(timer);
    if (active) tick();
  }

  // Track the school's clock even if the device is in a different time zone.
  function tick() {
    if (!saved) return;
    const {date,time}=schoolClock();
    const day=(new Date(date+'T12:00Z').getUTCDay()+6)%7;
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const ready=source==='published'||source==='sample';
    const selected=selection();
    const needsChoice=ready && !selected && classSubjects(saved.group,saved.shift).length===2;
    const rows=ready?schedule.filter(row=>row.group===saved.group && row.shift===saved.shift &&
      (!selected || row.kind!=='contraturno' || row.subgroup===selected.subgroup)):[];
    const daily=rows.filter(row=>row.day===day);
    const start=row=>row.time.slice(0,5);
    const end=row=>row.time.slice(-5);
    const now=!needsChoice && daily.find(row=>start(row)<=time && time<end(row));
    const next=daily.find(row=>row.subject && start(row)>time);
    const lessons=daily.filter(row=>row.subject);
    const later=rows.find(row=>row.subject && row.day>day) || rows.find(row=>row.subject);
    const status=element('div','','course-status');
    const title=element('h1');
    const detail=element('p');
    const following=element('div','','course-next');
    header.replaceChildren();
    const weekday=dateLabel(date,{weekday:'long'});
    const heading=element('h2',weekday[0].toUpperCase()+weekday.slice(1));
    heading.id='course-day';
    header.append(heading,element('small',dateLabel(date,{day:'numeric',month:'long'})+' · '+time+' · Córdoba'));
    if (source==='sample') header.prepend(element('b',tr('Horario de ejemplo','Sample timetable'),'course-sample'));
    list.replaceChildren();
    if (!ready) {
      title.textContent=source==='loading'?tr('Cargando horario…','Loading timetable…'):
        tr('Horario no disponible','Timetable unavailable');
      detail.textContent=source==='loading'?'':tr('Reintentá desde Horarios.','Retry from Timetable.');
    } else if (needsChoice) {
      status.textContent=label('contraturno');
      title.textContent=tr('Elegí tu grupo','Choose your group');
      detail.textContent=tr('Estás viendo ambos grupos. Elegí tu materia para ver tu próxima clase.',
        'Both groups are shown. Choose your subject to see your next lesson.');
      const choose=element('button',tr('Elegir materia','Choose subject'),'text-link');
      choose.type='button';
      choose.onclick=open;
      following.append(choose,icon('arrow'));
    } else if (now || next) {
      const row=now||next;
      status.textContent=now?tr('Ahora','Now'):tr('Próxima clase','Next lesson');
      title.textContent=subject(row);
      detail.textContent=[row.time,row.subject?room(row):''].filter(Boolean).join(' · ');
      if (next) {
        const diff=minutes(start(next))-minutes(time);
        const wait=(diff>=60?Math.floor(diff/60)+' h ':'')+(diff%60?diff%60+' min':'');
        following.append(element('b',tr('En ','In ')+wait.trim()),
          now?subject(next):tr('Empieza la clase','Class starts'));
      } else following.append(tr('Último bloque de hoy','Last period today'));
    } else {
      title.textContent=lessons.length?tr('Terminó la jornada','Classes are over'):
        tr('Sin clases para hoy','No lessons today');
      detail.textContent=later?tr('Según el horario semanal','According to the weekly timetable'):
        tr('No hay clases cargadas para este curso y turno.','No lessons listed for this class and shift.');
      if (later) following.append(element('b',label('days')[later.day]+' · '+start(later)),subject(later));
    }
    if (source==='sample') status.prepend(tr('Ejemplo','Sample')+(status.textContent?' · ':''));
    summary.replaceChildren(status,title,detail,following);
    if (temporary) summary.append(element('small',tr('Disponible solo en esta pestaña.','Only saved in this tab.')));
    for (const row of daily) {
      const line=element('div','','course-row');
      if (!row.subject) line.classList.add('course-break');
      const info=element('div');
      if (row.kind==='contraturno') info.append(element('b',label('contraturno')+' · '+label('subgroup')+' '+row.subgroup));
      info.append(element('span',subject(row)));
      if (row.subject && room(row)) info.append(element('small',room(row)));
      if (row===now) {
        line.setAttribute('aria-current','time');
        info.prepend(element('b',tr('Ahora','Now')));
      }
      line.append(element('span',row.time,'course-time'),info);
      list.append(line);
    }
    if (!daily.length) list.append(element('p',!ready?title.textContent:tr('No hay clases en el horario de hoy.','No lessons scheduled today.')));
    // Keep the detail link focused across minute updates.
    link.hidden=!lessons.length;
    if (lessons.length) {
      link.onclick=()=>useSchedule(String(day));
      link.replaceChildren(tr('Ver detalle de hoy','View today’s details'),icon('arrow'));
    }
    clearTimeout(timer);
    timer=setTimeout(tick,60050-Date.now()%60000);
  }
  byId('langBtn').addEventListener('click',render);
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) tick()});
  if (saved) useSchedule('all');
  render();
  return {
    get selected(){return saved},
    listen(fn){onChange=fn},
    update(value){
      source=value;
      if (modal.open) refreshChoices();
      render();
    }
  };
}
