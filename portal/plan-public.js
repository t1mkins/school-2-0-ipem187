// The original planner script supplies the translated labels and timetable renderers.
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Cordoba',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function schoolClock() {
  const parts=Object.fromEntries(clock.formatToParts().map(p=>[p.type,p.value]));
  return {date:[parts.year,parts.month,parts.day].join('-'),time:parts.hour+':'+parts.minute};
}
export const today=()=>schoolClock().date;
export const dateLabel=(day,options)=>new Date(day+'T12:00:00Z').toLocaleDateString(
  document.documentElement.lang==='en'?'en-GB':'es-AR',{timeZone:'UTC',...options});
export const eventOrder=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
export const lessonOrder=(a,b)=>(a.group+a.shift+a.day+a.start).localeCompare(b.group+b.shift+b.day+b.start);
export const eventId=item=>'event-'+item.id;

export function publicPlan({site,faq,refreshSearch,course,exams,element,icon,tr,supabase,app}) {
  let month='';
  let calendar=null;
  let hasSchedule=false, status='loading';
  let generation=0;
  const text=(key,value)=>{document.querySelector('[data-i18n="'+key+'"]').textContent=value};
  const local=(item,key)=>item[key+'_'+tr('es','en')];
  const monthOf=item=>item.date.slice(0,7);
  const grid=byId('calendarGrid');
  const weekdays=grid.firstElementChild;
  const calendarTitle=byId('monthTitle');
  const controls=element('div','','month-controls');
  function change(delta) {
    const d=new Date(month+'-01T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth()+delta);
    month=d.toISOString().slice(0,7);
    if (location.hash.startsWith('#event-')) {
      try { history.replaceState(null,'','#calendar'); } catch { location.hash='calendar'; }
    }
    renderMonth();
  }
  function step(delta) {
    const b=element('button','','month-step');
    b.type='button';
    b.append(icon(delta<0?'back':'arrow'));
    b.onclick=()=>change(delta);
    return b;
  }
  const previous=step(-1),next=step(1);
  const jump=element('button','','text-link month-jump');
  jump.type='button';
  const picker=element('div','','month-picker');
  picker.hidden=true;
  const monthPick=element('select'),yearPick=element('select');
  for (let y=2000;y<=2099;y++) yearPick.add(new Option(String(y),String(y)));
  monthPick.onchange=yearPick.onchange=()=>{
    month=yearPick.value+'-'+monthPick.value;
    change(0);
  };
  jump.setAttribute('aria-expanded','false');
  jump.onclick=()=>{
    picker.hidden=!picker.hidden;
    jump.setAttribute('aria-expanded',String(!picker.hidden));
    if (!picker.hidden) monthPick.focus({preventScroll:true});
  };
  picker.append(monthPick,yearPick);
  controls.append(previous,jump,next,picker);

  function dayBox(item,tag) {
    const date=element(tag,'',tag==='time'?'':'datebox');
    const name=dateLabel(item.date,{month:'short'});
    date.append(element('b',String(Number(item.date.slice(-2)))));
    if (tag==='time') {
      date.dateTime=item.date;
      date.append(name);
    } else date.append(element('small',name));
    return date;
  }

  function renderMonth() {
    const first=new Date(month+'-01T12:00:00Z');
    const offset=(first.getUTCDay()+6)%7;
    const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    const name=dateLabel(month+'-01',{month:'long',year:'numeric'});
    calendarTitle.textContent=name[0].toUpperCase()+name.slice(1);
    calendarTitle.after(controls);
    jump.textContent=tr('Elegir mes','Choose month');
    jump.prepend(icon('calendar'));
    monthPick.setAttribute('aria-label',tr('Mes','Month'));
    yearPick.setAttribute('aria-label',tr('Año','Year'));
    monthPick.replaceChildren();
    for (let i=1;i<=12;i++) {
      const mm=String(i).padStart(2,'0');
      monthPick.add(new Option(dateLabel('2020-'+mm+'-01',{month:'long'}),mm));
    }
    monthPick.value=month.slice(-2);
    yearPick.value=month.slice(0,4);
    previous.setAttribute('aria-label',tr('Mes anterior','Previous month'));
    next.setAttribute('aria-label',tr('Mes siguiente','Next month'));
    previous.disabled=month==='2000-01';
    next.disabled=month==='2099-12';
    const entries=calendar.filter(item=>monthOf(item)===month);
    const list=byId('eventList');
    list.replaceChildren();
    grid.replaceChildren(weekdays);
    const now=today();
    let week;
    for (let n=1-offset;n<=last;n++) {
      if ((n+offset-1)%7===0) {
        week=element('div','','cal-week');
        grid.append(week);
      }
      const date=month+'-'+String(n).padStart(2,'0');
      const matches=entries.filter(item=>item.date===date);
      const tile=element(matches.length?'a':'div','','cal-day');
      if (n>0) tile.append(element('b',String(n)));
      if (matches.length) {
        tile.href='#'+eventId(matches[0]);
        tile.setAttribute('aria-label',dateLabel(date,{dateStyle:'long'})+' · '+matches.map(e=>local(e,'title')).join(' · '));
      }
      if (now===date) tile.classList.add('is-today');
      week.append(tile);
    }
    byId('month').querySelector('.month-hint').hidden=!entries.length;
    if (!entries.length) list.append(element('p',tr('No hay eventos publicados para este mes.','No events published for this month.')));
    for (const item of entries) {
      const entry=element('article','','calendar-entry');
      entry.id=eventId(item);
      entry.tabIndex=-1;
      const copy=element('div','','entry-copy');
      const when=[dateLabel(item.date,{weekday:'long'}),item.time].filter(Boolean).join(' · ');
      const title=element('h3',local(item,'title'));
      title.id='title-'+item.id;
      entry.setAttribute('aria-labelledby',title.id);
      copy.append(element('small',when),title,element('p',local(item,'detail')));
      entry.append(dayBox(item,'time'),copy);
      list.append(entry);
    }
    markEvent(byId(location.hash.slice(1)));
    const active=entries.find(item=>'#'+eventId(item)===location.hash);
    if (active) {
      const sameDay=entries.find(item=>item.date===active.date);
      grid.querySelector('a[href="#'+eventId(sameDay)+'"]')?.setAttribute('aria-current','date');
    }
  }

  let agendaTimer;
  function renderCalendar() {
    const active=calendar.find(item=>'#'+eventId(item)===location.hash);
    const {date:now,time}=schoolClock();
    const upcoming=calendar.filter(item=>item.date>now || (item.date===now && (!item.time || item.time>=time)));
    if (active) month=monthOf(active);
    if (!month) month=monthOf(upcoming[0] || calendar[calendar.length-1] || {date:today()});
    text('calendarDesc',tr('Eventos publicados · Hora de Córdoba','Published events · Córdoba time'));
    text('upcoming',tr('Próximas fechas','Upcoming dates'));
    const agenda=byId('agenda');
    agenda.replaceChildren();
    if (!upcoming.length) agenda.append(element('p',tr('No hay próximos eventos.','No upcoming events.')));
    for (const item of upcoming.slice(0,3)) {
      const link=element('a','','event');
      link.href='#'+eventId(item);
      const title=element('div');
      title.append(element('strong',local(item,'title')),element('p',[item.date.slice(0,4),item.time].filter(Boolean).join(' · ')));
      const arrow=icon('arrow');
      arrow.classList.add('chevron');
      link.append(dayBox(item,'div'),title,arrow);
      agenda.append(link);
    }
    clearTimeout(agendaTimer);
    // An all-day event can precede today's first timed event.
    const next=upcoming.find(item=>item.date===now && item.time);
    const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
    const refreshAt=next?minute(next.time)+1:24*60;
    agendaTimer=setTimeout(renderCalendar,(refreshAt-minute(time))*60000-Date.now()%60000+50);
    renderMonth();
  }
  // Resolve a cross-month link before the planner focuses its target.
  function revealEvent(item) {
    if (item && monthOf(item)!==month) { month=monthOf(item); renderMonth(); }
  }
  window.addEventListener('hashchange',()=>{
    revealEvent(calendar?.find(row=>'#'+eventId(row)===location.hash));
  },true);

  function captions() {
    if (calendar===null) text('upcoming',tr('Agenda de ejemplo','Sample events'));
    if (hasSchedule) {
      text('scheduleDemo',tr('Horario semanal publicado por la administración','Weekly timetable published by the administration'));
      text('sampleData',tr('Horario publicado','Published timetable'));
    }
    if (calendar!==null || hasSchedule) {
      text('noticeText',tr('Prototipo no oficial. Los datos de ejemplo se indican en cada sección.',
        'Unofficial prototype. Sample data is marked in each section.'));
    }
    if (calendar!==null) renderCalendar();
  }
  function apply(data,fromDisk=false) {
    generation++;
    status=fromDisk?'cached':'ready';
    if (data.settings) site.apply(data.settings);
    if (app && !fromDisk) app.save(data);
    if ('faq' in data) faq.apply(data.faq);
    if ('exams' in data) exams.apply(data.exams);
    if (Array.isArray(data.calendar)) {
      calendar=data.calendar.slice().sort(eventOrder);
      month='';
    }
    if (Array.isArray(data.schedule)) {
      hasSchedule=true;
      const rows=data.schedule.filter(row=>classes.includes(row.group)).sort(lessonOrder).map(item=>({
        ...item,published:true,day:Number(item.day),subject:item.kind!=='break',
        time:timetableText(item.start+'–'+item.end)
      }));
      schedule.splice(0,schedule.length,...rows);
      const selected=byId('classSelect');
      const first=rows.find(r=>r.group===selected.value && r.subject) || rows.find(r=>r.subject);
      if (!course.selected && first && !rows.some(r=>r.group===selected.value && r.shift===shift && r.subject)) {
        selected.value=byId('quickClass').value=first.group;
        shift=first.shift;
      }
      renderSchedule();
      renderPreview();
      course.update('published');
    }
    captions();
    refreshSearch();
    if (calendar!==null && location.hash.startsWith('#event-') && !document.querySelector('dialog[open]')) displayPage();
  }
  captions();
  byId('langBtn').addEventListener('click',captions);
  async function requestPlanner() {
    const request=supabase.rpc('get_school_planner');
    // A connected device may be on an unresponsive network. Use the same
    // public-only snapshot and retry path as an offline start in that case.
    if(!app || typeof AbortController==='undefined')return request;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try {return await request.abortSignal(controller.signal)}
    finally {clearTimeout(timer)}
  }
  async function load() {
    const token=++generation;
    const {data,error}=app && !navigator.onLine?{error:{status:0}}:await requestPlanner();
    if (token!==generation) return;
    if (!error && data) {
      apply({faq:false,exams:false,...data});
      if (!hasSchedule) course.update('sample');
    }
    else if (['PGRST202','42883'].includes(error?.code)) {
      app?.save({schedule:null,calendar:null,exams:null,faq:null});
      faq.apply(false);
      exams.apply(false);
      status='error';
      refreshSearch();
      course.update('sample');
    }
    else if (app) {
      const cached=await app.fallback();
      if (token!==generation || !cached) return;
      apply(cached,true);
      if (!hasSchedule) course.update('error');
    }
    else {
      faq.apply(false);
      exams.apply(false);
      status='error';
      refreshSearch();
      course.update('error');
      for (const id of ['calendar','schedule']) {
        const warning=element('p','','team-note plan-unavailable');
        const retry=element('button','','text-link');
        function translate() {
          warning.replaceChildren(tr('No se pudo consultar la versión publicada. Se muestran ejemplos. ','Published data unavailable. Showing examples. '),retry);
          retry.textContent=tr('Reintentar','Retry');
        }
        translate();
        byId('langBtn').addEventListener('click',translate);
        retry.onclick=()=>{document.querySelectorAll('.plan-unavailable').forEach(n=>n.remove());load()};
        byId(id).querySelector('.page-title').after(warning);
      }
    }
  }
  return {apply,load,revealEvent,
    get status(){return status},
    get events(){return calendar || []},
    get lessons(){return hasSchedule ? schedule.filter(r=>r.published && r.subject) : []}
  };
}
