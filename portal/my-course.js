import {dateLabel,schoolClock} from './plan-public.js';

// This is a browser preference, independent of staff authentication.
export function myCourse({element,icon,tr,projectUrl}) {
  const key='ipem187-'+new URL(projectUrl).hostname+'-course';
  const valid=value=>classes.includes(value?.group) && classTurns(value.group).includes(value.shift);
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
  const clock=element('span','','school-clock');
  document.querySelector('.topline .identity').remove();
  document.querySelector('.topline .wrap').append(clock);
  const place=element('div','Córdoba, Argentina','course-place');
  place.prepend(icon('pin'));
  const dateHeading=element('h1');
  intro.append(place,document.querySelector('#paper-flight').content.cloneNode(true),dateHeading,manage);
  hero.querySelector('.hero-copy').replaceWith(intro);

  const foot=element('div','','course-links');
  const week=element('a','','week-link');
  week.href='#schedule';
  week.onclick=()=>useSchedule('all');
  const dayButton=element('button','','text-link');
  dayButton.setAttribute('aria-haspopup','dialog');
  foot.append(week,dayButton);
  sheet.append(summary,foot);
  book.append(sheet);

  const dailyPanel=element('dialog','','course-picker daily-panel');
  dailyPanel.setAttribute('aria-labelledby','daily-title');
  const heading=element('div','','course-head');
  const panelTitle=element('h2');
  panelTitle.id='daily-title';
  const closeDay=element('button','×');
  closeDay.onclick=()=>dailyPanel.close();
  heading.append(panelTitle,closeDay);
  const dailyContent=element('div','','daily-content');
  const changeCourse=element('button','','change-course');
  changeCourse.onclick=()=>{dailyPanel.close();open()};
  const tabs=element('div','','daily-tabs');
  const dateText=element('strong');
  const list=element('div','','course-list');
  const full=element('a','','text-link');
  full.href='#schedule';
  const weekly=element('a','','text-link');
  weekly.href='#schedule';
  weekly.onclick=()=>{dailyPanel.close();useSchedule('all')};
  const dailyLinks=element('div','','course-links');
  dailyLinks.append(weekly,full);
  dailyContent.append(changeCourse,tabs,dateText,list,dailyLinks);
  dailyPanel.append(heading,dailyContent);
  document.body.append(dailyPanel);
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
    selectTimetable(saved.group,saved.shift);
    byId('daySelect').value=day;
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
    const shifts=choices('shift','Turno',classTurns().map(s=>[s,label('turn'+s)]),initial.shift);
    const years=choices('year','Año',['1','2','3','4','5','6'].map(y=>[y,y+'°']),initial.group[0]);
    const divisions=choices('division',tr('División','Group'),['A','B'].map(d=>[d,d]),initial.group[1]);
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
      for(const input of shifts.querySelectorAll('input')){
        input.disabled=!classTurns().includes(input.value);
        input.parentElement.hidden=input.disabled;
      }
      if(!classTurns().includes(form.elements.shift.value))shifts.querySelector('input:enabled').checked=true;
      const turn=form.elements.shift.value;
      const active=classesFor(turn);
      const group=availableClass(form.elements.year.value+form.elements.division.value,turn);
      for(const input of years.querySelectorAll('input')){
        input.disabled=!active.some(id=>id[0]===input.value);
        input.parentElement.hidden=input.disabled;
        input.checked=input.value===group[0];
      }
      for(const input of divisions.querySelectorAll('input')){
        input.disabled=!active.includes(group[0]+input.value);
        input.parentElement.hidden=input.disabled;
        input.checked=input.value===group[1];
      }
      divisions.hidden=divisions.querySelectorAll('input:enabled').length===1 && group[1]==='A';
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
    sheet.hidden=!active;
    book.setAttribute('aria-labelledby',hero.classList.contains('on-break')?'holiday-title':active?'course-day':'previewTitle');
    manage.className=active?'course-edit':'course-choose';
    const selected=selection();
    const caption=element('span',active?groupLabel(saved.group)+' · '+label('turn'+saved.shift):name());
    if (selected) caption.append(' ',element('small',label('subgroup')+' '+selected.subgroup+' · '+subject(selected)));
    manage.replaceChildren(icon('academic'),caption,icon('down'));
    manage.setAttribute('aria-label',active?tr('Cambiar curso','Change class')+' · '+caption.textContent:name());
    week.textContent=tr('Ver semana','View week');
    tick();
  }

  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const start=row=>row.time.slice(0,5);
  const end=row=>row.time.slice(-5);
  const duration=n=>[(n>=60?Math.floor(n/60)+' h':''),n%60?n%60+' min':''].filter(Boolean).join(' ');
  const capitalize=text=>text[0].toUpperCase()+text.slice(1);
  let chosenDay;
  function tick() {
    clearTimeout(timer);
    timer=setTimeout(tick,60050-Date.now()%60000);
    const {date,time}=schoolClock();
    clock.replaceChildren(icon('clock'),'Córdoba · '+time);
    const weekday=capitalize(dateLabel(date,{weekday:'long'}));
    dateHeading.replaceChildren(weekday+' ',element('span',dateLabel(date,{day:'numeric',month:'long'})));
    if (!saved) return;
    const day=(new Date(date+'T12:00Z').getUTCDay()+6)%7;
    const ready=source==='published'||source==='sample';
    const selected=selection();
    const needsChoice=ready && !selected && classSubjects(saved.group,saved.shift).length===2;
    const rows=ready?schedule.filter(row=>row.group===saved.group && row.shift===saved.shift &&
      (!selected || row.kind!=='contraturno' || row.subgroup===selected.subgroup)):[];
    const daily=rows.filter(row=>row.day===day);
    const now=!needsChoice && daily.find(row=>start(row)<=time && time<end(row));
    const next=daily.find(row=>row.subject && start(row)>time);
    const later=rows.find(row=>row.subject && row.day>day) || rows.find(row=>row.subject);
    const status=element('div','','course-status');
    const title=element('h2');
    title.id='course-day';
    const detail=element('p');
    const following=element('div','','course-next');
    const progress=element('div','','period-progress');
    if (!ready) {
      title.textContent=source==='loading'?tr('Cargando horario…','Loading timetable…'):
        tr('Horario no disponible','Timetable unavailable');
      detail.textContent=source==='loading'?'':tr('Reintentá desde Horarios.','Retry from Timetable.');
    } else if (needsChoice) {
      status.textContent=label('contraturno');
      title.textContent=tr('Elegí tu grupo','Choose your group');
      detail.textContent=tr('Elegí tu materia para ver tu próxima clase.','Choose your subject to see your next lesson.');
      const choose=element('button',tr('Elegir materia','Choose subject'),'text-link');
      choose.onclick=open;
      following.append(choose);
    } else if (now || next) {
      const row=now||next;
      const remaining=minutes(end(row))-minutes(time);
      if (now) {
        const state=now.subject?tr('En clase','In class'):tr('En recreo','On break');
        status.append(state+' · '+tr(remaining===1?'Queda ':'Quedan ','')+duration(remaining)+tr('',' left'));
        const fill=element('div');
        fill.style.width=(100*(1-remaining/(minutes(end(row))-minutes(start(row)))))+'%';
        progress.append(fill);
      } else {
        status.append(tr('Próxima clase · En ','Next lesson · In ')+duration(minutes(start(row))-minutes(time)));
      }
      title.textContent=subject(row);
      detail.textContent=[row.time,row.subject?room(row):''].filter(Boolean).join(' · ');
      const after=daily[daily.indexOf(row)+1];
      if (after) {
        const info=element('div');
        info.append(element('small',tr('Después','Up next')+' · '+start(after)),element('strong',subject(after)));
        following.append(info,element('span',duration(minutes(end(after))-minutes(start(after)))));
      } else following.append(tr('Último bloque de hoy','Last period today'));
    } else {
      title.textContent=daily.some(row=>row.subject)?tr('Terminó la jornada','Classes are over'):
        tr('Sin clases para hoy','No lessons today');
      detail.textContent=later?tr('Según el horario semanal','According to the weekly timetable'):
        tr('No hay clases cargadas para este curso y turno.','No lessons listed for this class and shift.');
      if (later) following.append(element('strong',subject(later)),element('span',label('days')[later.day]+' · '+start(later)));
    }
    if (status.textContent) status.prepend(icon('clock'));
    summary.replaceChildren(status,title,detail,progress,following);
    if (source==='sample') summary.prepend(element('b',tr('Horario de ejemplo','Sample timetable'),'course-sample'));
    if (temporary) summary.append(element('small',tr('Disponible solo en esta pestaña.','Only saved in this tab.')));
    dayButton.hidden=!ready||needsChoice;
    dayButton.replaceChildren(day<5?tr('Horario de hoy','Today’s classes'):tr('Ver por día','View by day'),icon('arrow'));
    dayButton.onclick=()=>{
      chosenDay=day<5?day:0;
      drawDay(rows,now,date,day);
      dailyPanel.showModal();
      dailyPanel.scrollTop=0;
    };
    if (dailyPanel.open) drawDay(rows,now,date,day);
  }

  function drawDay(rows,now,date,day) {
    panelTitle.textContent=label('navSchedule');
    closeDay.setAttribute('aria-label',tr('Cerrar','Close'));
    changeCourse.replaceChildren(...manage.cloneNode(true).childNodes);
    weekly.textContent=week.textContent;
    full.replaceChildren(tr('Ver detalle','Full details'),icon('arrow'));
    full.onclick=()=>{dailyPanel.close();useSchedule(String(chosenDay))};
    const monday=Date.parse(date+'T12:00Z')+(day>=5?7-day:-day)*86400000;
    for (let i=0;i<5;i++) {
      const iso=new Date(monday+i*86400000).toISOString().slice(0,10);
      const name=capitalize(dateLabel(iso,{weekday:'long',day:'numeric',month:'long'}));
      const tab=tabs.children[i]||element('button');
      tab.setAttribute('aria-pressed',String(chosenDay===i));
      tab.setAttribute('aria-label',name);
      tab.replaceChildren(label('days')[i].slice(0,3),element('b',String(Number(iso.slice(-2)))));
      if (chosenDay===i) dateText.textContent=name;
      tab.onclick=()=>{chosenDay=i;drawDay(rows,now,date,day)};
      if (!tab.parentNode) tabs.append(tab);
    }
    list.replaceChildren();
    if (source==='sample') list.append(element('b',tr('Horario de ejemplo','Sample timetable'),'course-sample'));
    const daily=rows.filter(row=>row.day===chosenDay);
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
    if (!daily.length) list.append(element('p',tr('Sin clases para este día.','No lessons on this day.')));
  }
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) tick()});
  if (saved) useSchedule('all');
  render();
  return {
    get selected(){return saved},
    listen(fn){onChange=fn},
    divisionsChanged(){
      if(saved && !valid(saved)){
        // A subgroup belongs to a particular division and regular shift.
        const turn=classTurns(saved.group[0]).includes(saved.shift)?saved.shift:classTurns(saved.group[0])[0];
        saved=timetableChoice={group:availableClass(saved.group,turn),shift:turn};
        try {localStorage.setItem(key,JSON.stringify(saved))} catch {temporary=true}
        useSchedule('all');
      }else renderSchedule();
      renderPreview();
      if(modal.open)refreshChoices();
      render();
      onChange();
    },
    update(value){
      source=value;
      if (modal.open) refreshChoices();
      render();
    }
  };
}
