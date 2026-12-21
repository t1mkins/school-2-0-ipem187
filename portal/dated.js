// All date arithmetic is on Córdoba civil dates. Day 0 is Monday.
export const weekday=date=>(new Date(date+'T12:00Z').getUTCDay()+6)%7;
export function addDays(date,n) {
  const d=new Date(date+'T12:00Z');
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
export const monday=date=>addDays(date,-weekday(date));
const period=row=>row.start+'–'+row.end;
const original=(base,change)=>base.find(r=>r.id===change.lesson);
export function describe(base,change,tr,dateLabel) {
  const src=original(base,change);
  const title=row=>row['title_'+tr('es','en')];
  const when=date=>dateLabel(date,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const info=row=>[title(row),row.teacher,row.room && label('thRoom')+' '+row.room].filter(Boolean).join(' · ');
  const caption={cancel:tr('Clase suspendida','Cancelled lesson'),move:tr('Cambio de horario','Rescheduled lesson'),
    replace:tr('Reemplazo','Substitution')}[change.action];
  const from=when(change.date)+' · '+period(src);
  const to=change.action==='move'?when(change.target)+' · '+period(change):'';
  return {caption,from,to,subject:info(src),replacement:change.action==='replace'?info(change):''};
}

// The base rows remain untouched. Only the outgoing occurrence disappears.
export function datedRows(base,changes,date) {
  const day=weekday(date);
  const overrides=new Map(changes.filter(c=>c.date===date).map(c=>[c.lesson,c]));
  const moved=changes.filter(c=>c.action==='move' && c.target===date);
  const byId=new Map(base.map(r=>[r.id,r]));
  const adapt=(row,c)=>({...row,title_es:c.title_es,title_en:c.title_en,teacher:c.teacher,room:c.room,
    start:c.start,end:c.end,time:period(c),day,change:c.action});
  const rows=[];
  for (const row of base) {
    if (Number(row.day)!==day) continue;
    const c=overrides.get(row.id);
    if (!c) rows.push(row);
    else if (c.action==='replace') rows.push(adapt(row,c));
  }
  for (const c of moved) if (byId.has(c.lesson)) rows.push(adapt(byId.get(c.lesson),c));
  return rows.sort((a,b)=>period(a).localeCompare(period(b)));
}

export function changeCard(base,c,{element,tr,dateLabel}) {
  const desc=describe(base,c,tr,dateLabel);
  const node=element('article','','change-card');
  node.append(element('b',desc.caption),element('p',desc.from),element('strong',desc.subject));
  if (desc.to || desc.replacement) node.append(element('p','→ '+(desc.to||desc.replacement),'change-to'));
  return node;
}

export function datedTimetable({element,tr,icon,today,dateLabel}) {
  let changes=[],selected='',currentDay=today(),timer;
  const ui={element,tr,dateLabel};
  const bar=element('div','','dated-week');
  const notes=element('div','','dated-notes');
  notes.setAttribute('aria-live','polite');
  const empty=byId('scheduleEmpty').querySelector('p');
  byId('scheduleInfo').before(bar,notes);
  const step=dir=>{
    const btn=element('button','','month-step');
    btn.type='button';
    btn.append(icon(dir<0?'back':'arrow'));
    btn.onclick=()=>{selected=addDays(start(),dir*7);renderSchedule()};
    return btn;
  };
  const prev=step(-1),next=step(1),reset=element('button','','text-link');
  const range=element('strong');
  reset.type='button';
  reset.onclick=()=>{selected='';renderSchedule()};
  const middle=element('div');
  middle.append(range,reset);
  bar.append(prev,middle,next);
  const start=()=>selected||monday(today());
  const week=date=>Array.from({length:5},(_,i)=>datedRows(schedule,changes,addDays(date,i))).flat();
  const matching=(group,turn)=>{
    const ids=new Set(schedule.filter(r=>r.group===group && r.shift===turn).map(r=>r.id));
    return changes.filter(c=>ids.has(c.lesson));
  };
  function rows(group,turn,days) {
    const first=start();
    const fmt=(d,year)=>dateLabel(d,{day:'numeric',month:'short',...(year?{year:'numeric'}:{})});
    range.textContent=fmt(first,false)+' – '+fmt(addDays(first,4),true);
    prev.setAttribute('aria-label',tr('Semana anterior','Previous week'));
    next.setAttribute('aria-label',tr('Semana siguiente','Next week'));
    reset.textContent=tr('Esta semana','This week');
    reset.hidden=first===monday(today());
    const dates=days.map(i=>addDays(first,i));
    const visible=matching(group,turn).filter(c=>dates.includes(c.date)||dates.includes(c.target));
    notes.replaceChildren(...visible.map(c=>changeCard(schedule,c,ui)));
    const result=week(first);
    empty.textContent=visible.length && !result.some(r=>r.group===group && r.shift===turn && days.includes(r.day) && r.subject)
      ?tr('No quedan clases para esta selección.','No lessons remain for this selection.'):label('empty');
    return result;
  }
  function refresh() {
    clearTimeout(timer);
    if (today()!==currentDay) {
      currentDay=today();
      renderSchedule();
      renderPreview();
    }
    timer=setTimeout(refresh,60050-Date.now()%60000);
  }
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) refresh()});
  refresh();
  return {rows,current:()=>week(monday(today())),reset:()=>{selected=''},
    set(data){changes=data.slice().sort((a,b)=>a.date.localeCompare(b.date))},
    forClass:matching,card:c=>changeCard(schedule,c,ui)};
}
