// Standalone review only. All dates, rooms and stories below are illustrative.
'use strict';
const root=document.querySelector('#root'),sheet=document.querySelector('#sheet');
const icons=ICON_PATHS;
const plane=`PAPER_PLANE`;
const storage='ipem187.home196.example';
let pref={lang:'es',year:6,division:'B',shift:'M',group:1};
try{
  const p=JSON.parse(localStorage.getItem(storage));
  if(p && ['es','en'].includes(p.lang) && [1,2,3,4,5,6].includes(p.year) &&
    ['A','B'].includes(p.division) && ['M','T'].includes(p.shift) && [1,2].includes(p.group))
    for(const k of Object.keys(pref)) pref[k]=p[k];
}catch{}
function remember(){try{localStorage.setItem(storage,JSON.stringify(pref))}catch{}}
const es=()=>pref.lang==='es',t=text=>text.split('|')[es()?0:1]??text;
const ico=k=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const btn=(id,body,cls='',label='')=>`<button type="button" data-act="${id}" class="${cls}" ${label?'aria-label="'+t(label)+'"':''}>${body}</button>`;
const sq=(id,icon,label,cls='')=>btn(id,ico(icon),'sq '+cls,label);
const labels={home:'Inicio|Home',schedule:'Horarios|Timetable',calendar:'Calendario|Calendar',news:'Noticias|News',avisos:'Avisos|Notices',exams:'Exámenes|Exams',about:'La escuela|School',contact:'Contacto|Contact',faq:'Preguntas frecuentes|FAQs',course:'Mi curso|My class',search:'Buscar|Search',account:'Ingreso del personal|Staff sign-in',menu:'Menú|Menu',time:'Hora de ejemplo|Demo time'};
const name=k=>t(labels[k]);
const days=['Lunes|Monday','Martes|Tuesday','Miércoles|Wednesday','Jueves|Thursday','Viernes|Friday'];
const subjects=['Matemática|Math','Lengua y Literatura|Language and Literature','Economía|Economics','Inglés|English','Historia|History','Geografía|Geography','Biología|Biology','Educación Artística|Art','Informática|Computing','Ciencias Naturales|Natural Sciences'];
const pairs={5:['Proyecto A|Project A','Proyecto B|Project B'],6:['Marco Jurídico|Legal Framework','Administración Financiera|Financial Management']};
const shift=()=>pref.shift==='M'?t('Mañana|Morning'):t('Tarde|Afternoon');
const className=()=>es()?pref.year+'º '+pref.division:'Year '+pref.year+' '+pref.division;
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const date=d=>es()?d+' de marzo':d+' March';
const range=r=>clock(r.start)+'–'+clock(r.end);
const hours=r=>[range(r),r.room].filter(Boolean).join(' · ');
const TODAY=2;
let chosenDay=TODAY,base=580,started=Date.now();
const now=()=>Math.min(1439,base+Math.floor((Date.now()-started)/60000));
function periods(day){
  const morning=pref.shift==='M';
  const offset=morning?0:330;
  const mainRoom=t('Aula |Room ')+(pref.year*2+(pref.division==='B'?2:1));
  const pool=pref.year>=4?[1,2,0,3,4,5,8,7]:[9,0,1,3,4,5,6,7];
  const index=(day+pref.year*2+(pref.division==='A'?1:0)+2)%pool.length;
  const subject=i=>subjects[pool[(index+i)%pool.length]];
  const list=[];
  function add(start,end,topic,room=mainRoom,kind='lesson'){list.push({start,end,topic:t(topic),room,kind})}
  add(450+offset,530+offset,subject(0));
  add(530+offset,545+offset,'Recreo|Break','','break');
  add(545+offset,610+offset,subject(1));
  add(610+offset,625+offset,'Recreo|Break','','break');
  add(625+offset,705+offset,subject(2));
  add(705+offset,745+offset,subject(3));
  if(day===2 && pref.year>=5){
    const start=(morning?870:540)+(pref.group-1)*10;
    add(start,start+80,pairs[pref.year][pref.group-1],t('Aula |Room ')+(6+pref.group),'group');
  }
  if(day===1 || day===3){
    const start=morning?900:540;
    add(start,start+60,'Educación Física|Physical Education',t('Patio|School yard'),'pe');
  }
  return list.sort((a,b)=>a.start-b.start);
}
function lessonState(){
  const minute=now(),rows=periods(TODAY);
  const current=rows.find(r=>r.start<=minute && minute<r.end);
  const future=rows.filter(r=>r.start>minute);
  const ended=!current && !future.length;
  const main=current||future[0]||periods(TODAY+1)[0];
  const next=ended?null:current?future[0]:future[1];
  const diff=current?main.end-minute:main.start-minute;
  const status=ended?t('Mañana · Primera clase|Tomorrow · First class'):!current?
    (es()?'Empieza en ':'Starts in ')+duration(diff):
    (es()?(diff===1?'Queda ':'Quedan ')+diff+' min':diff+' min left');
  return {main,next,current,ended,status,minute};
}
const duration=n=>[n>=60?Math.floor(n/60)+' h':'',n%60?n%60+' min':''].filter(Boolean).join(' ');
function courseButton(){
  const extra=pref.year>=5?`<small>${t('Grupo |Group ')}${pref.group} · ${t(pairs[pref.year][pref.group-1])}</small>`:'';
  return btn('course',ico('academic')+`<span>${className()} · ${shift()}${extra}</span>`+ico('down'),'course');
}
function book(){
  const {main,next,current,ended,status,minute}=lessonState();
  const what=main.kind==='break'?t('En pausa|On break'):main.kind==='group'?'Contraturno':t('En clase|In class');
  const progress=current?`<div class="progress" role="progressbar" aria-label="${main.topic}" aria-valuenow="${Math.floor(100*(minute-main.start)/(main.end-main.start))}"><div style="transform:scaleX(${(minute-main.start)/(main.end-main.start)})"></div></div>`:'';
  const after=next?`<div><small>${t('Después|Next')} · ${clock(next.start)}</small><strong>${next.topic}</strong></div><span class="time">${next.room||duration(next.end-next.start)}</span>`:
    `<div><small>${ended?t('Terminaste por hoy|Finished for today'):t('Fin de la jornada|School day ends')}</small><strong>${ended?t(days[3])+' '+date(11):clock(main.end)}</strong></div>`;
  return `<div class="status">${ico('clock')}${current?what+' · ':''}${status}</div>
    <h2>${main.topic}</h2>
    <div class="detail">${hours(main)}</div>${progress}
    <div class="next between">${after}</div>
    <div class="book-foot between">${btn('week',t('Ver semana|View week'))}${btn('schedule',t('Horario de hoy|Today’s classes')+ico('arrow'))}</div>`;
}
function notices(){
  const room=pref.year*2+(pref.division==='B'?2:1);
  return [
    {title:es()?'Cambio de aula para '+className():'Room change for '+className(),
      meta:shift()+' · '+date(10),body:es()?'Hoy las clases del turno '+(pref.shift==='M'?'mañana':'tarde')+' de '+className()+' se dictan en el aula '+room+'. El horario de esta página ya incluye el cambio.':'Today, '+className()+' has '+shift().toLowerCase()+' classes in Room '+room+'. The timetable on this page already shows the change.'},
    {title:t('Biblioteca abierta el viernes|Library open on Friday'),meta:t('Toda la escuela|Whole school')+' · '+date(12),
      body:t('El viernes la biblioteca abre de 08:00 a 16:00. Podés devolver libros durante los recreos.|The library opens from 08:00 to 16:00 on Friday. You can return books during breaks.')}
  ];
}
const stories=[
 {title:'Una feria para aprender a emprender|A fair for young entrepreneurs',day:9,art:'market',by:'Equipo de Economía|Economics team',
  body:'Los cursos de sexto año preparan una feria en el patio. Cada equipo eligió un producto, calculó cuánto cuesta hacerlo y armó un presupuesto.|Year 6 classes are preparing a fair in the school yard. Each team chose a product, worked out the production costs and prepared a budget.',
  more:'El viernes 12 de marzo, de 10:00 a 12:00, las familias podrán recorrer los puestos y conversar con los equipos sobre sus proyectos.|On Friday 12 March, from 10:00 to 12:00, families can visit the stalls and ask the teams about their projects.'},
 {title:'La biblioteca suma nuevas lecturas|New books in the library',day:8,art:'books',by:'Biblioteca escolar|School library',
  body:'Esta semana se incorporaron cuentos de autoras y autores cordobeses. Los libros están disponibles para leer en la biblioteca o llevar a casa.|This week the school library added short stories by writers from Córdoba. You can read the books at school or borrow them to take home.',
  more:'El viernes habrá una mesa de recomendaciones junto a la entrada de la biblioteca.|On Friday, look for the recommended books table by the library entrance.'}
];
function agenda(){
  return [
    {day:11,time:pref.shift==='M'?'11:30':'17:00',title:'Reunión de familias|Family meeting',place:t('Salón de actos|Assembly hall'),
      text:'Encuentro con las familias para conversar sobre los horarios y los proyectos del trimestre.|Families can meet the school team to discuss timetables and projects for this term.'},
    {day:12,time:'10:00',title:'Feria de emprendimientos|Enterprise fair',place:t('Patio|School yard'),text:stories[0].body},
    {day:15,time:pref.shift==='M'?'08:30':'14:00',title:'Mesa de Matemática|Math exam',place:t('Aula 12|Room 12'),exam:true,
      text:'Traé los materiales de geometría y una calculadora. La mesa corresponde al curso seleccionado.|Bring your geometry tools and a calculator. This exam is for the selected class.'},
    {day:18,time:'10:30',title:'Encuentro de lectura|Reading group',place:t('Biblioteca|Library'),text:stories[1].body}
  ];
}
// Original spot drawings in the same ink and yellow as the school notebook.
function illustration(key){
  const art=key==='market'?`<path d="M35 58v62m90-62v62M25 101h110v25H25z" fill="#fffdf5"/>
    <path d="M22 52 37 24h86l15 28v6c0 15-22 15-22 0 0 15-24 15-24 0 0 15-24 15-24 0 0 15-24 15-24 0 0 15-22 15-22 0Z" fill="#ffce36"/>
    <path d="m44 52 10-28h17l-3 28v6c0 15-24 15-24 0Zm48 0-3-28h17l10 28v6c0 15-24 15-24 0Z" fill="#fffdf5"/>
    <path d="M23 52h114M47 101V83h20v18m-10-18v9m22 9V79h29v22M72 112h16"/><path d="M23 126h116M9 126h5M88 16v-6m-7 9-6-6m20 6 6-6"/>`:
    `<g transform="rotate(-10 80 78)"><path d="M42 40h84v25H42a12 12 0 0 1 0-25Z" fill="#ffce36"/>
    <path d="M109 65H29v25h80a12 12 0 0 0 0-25ZM42 90h84v25H42a12 12 0 0 1 0-25Z" fill="#fffdf5"/>
    <path d="M110 65H29v9h81q6 4 0 8H29v8h81a12 12 0 0 0 0-25Zm-47 35v26l9-7 8 7v-26Z" fill="#ffce36"/>
    <path d="M119 48H46m0 8h73m0 44H86m-30 0H44M54 34v-9m-9 11-7-6m25 6 6-6"/></g>`;
  return `<span class="illustration"><svg viewBox="0 0 160 140" aria-hidden="true" fill="none" stroke="#781333" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.5">${art}</svg></span>`;
}
function row(id,lead,title,hint='',cls=''){
  const copy=`<strong>${title}</strong>`,small=hint?`<small>${hint}</small>`:'';
  return btn(id,lead+`<span class="copy">${cls==='story'?small+copy:copy+small}</span>`+ico('next'),'row '+cls);
}
const seal=key=>`<span class="seal">${ico(key)}</span>`;
const stamp=day=>`<span class="stamp"><b>${day}</b>${t('mar|Mar')}</span>`;
const eventRow=(item,i)=>row('event-'+i,stamp(item.day),t(item.title),item.time+' · '+item.place);
const newsRow=(item,i)=>row('story-'+i,illustration(item.art),t(item.title),date(item.day),'story');
const noticeRow=(item,i)=>row('notice-'+i,seal('avisos'),item.title,item.meta);
const caption=(text,id)=>`<div class="caption"><h2>${t(text)}</h2>${btn(id,t('Ver todo|View all')+ico('arrow'),'',text)}</div>`;
function nav(keys,mobile=false){
  return `<nav class="${mobile?'bottom mobile':''}" aria-label="${t('Secciones|Sections')}">${keys.map(k=>btn(k,(mobile?ico(k):'')+name(k),k==='home'?'active':'')).join('')}</nav>`;
}
const timeLabel=()=>ico('clock')+t('Ejemplo|Demo')+' · '+clock(now())+ico('down');
function render(){
  document.documentElement.lang=es()?'es-AR':'en';
  document.title='IPEM 187 · '+name('home')+' 1.96 · Demo';
  const notice=notices()[0];
  const hero=`<div class="hero"><div class="wrap spread"><div class="intro">
    <div class="meta">${ico('pin')}Córdoba, Argentina</div>${plane}
    <h1>${es()?'Miércoles <span>10 de marzo</span>':'Wednesday <span>10 March</span>'}</h1>${courseButton()}</div>
    <section class="planner" aria-label="${name('schedule')}"><div class="rings" aria-hidden="true">${'<i></i>'.repeat(7)}</div><span class="bookmark"></span><div id="today">${book()}</div></section></div></div>`;
  const alert=btn('notice-0',seal('avisos')+`<span><b>${t('Aviso importante|Important notice')}</b><span class="text">${notice.title}</span></span>`+ico('arrow'));
  root.innerHTML=`<div class="info"><div class="wrap between">${t('Prototipo no oficial|Unofficial prototype')}${btn('time',timeLabel())}</div></div>
    <header><div class="wrap top">${btn('home','<span class="crest"></span><span>IPEM 187<small>José Américo Malanca</small></span>','brand')}
    ${nav(['home','schedule','calendar','news','avisos'])}
    <div class="tools">${sq('search','search',labels.search)}${sq('account','account',labels.account,'user')}
    ${btn('lang',ico('world')+(es()?'EN':'ES'),'language')}${sq('menu','menu',labels.menu)}</div></div></header>
    <main>${hero}<div class="wrap notice">${alert}</div><div class="wrap columns">
    <section>${caption('Próximas fechas|Coming up','calendar')}${agenda().slice(0,3).map(eventRow).join('')}</section>
    <section>${caption('Últimas noticias|Latest news','news')}${stories.map(newsRow).join('')}</section></div></main>
    <footer><div class="wrap"><div><b>IPEM 187 · José Américo Malanca</b><small>${t('Maqueta 1.96 · Datos de ejemplo|Preview 1.96 · Sample data')}</small></div>
    <div class="line">${['avisos','exams','about','contact','faq'].map(k=>btn(k,name(k))).join('')}</div></div></footer>
    ${nav(['home','schedule','calendar','news'],true)}`;
}

let trail=[],focusBefore,screenId='',lastMinute=now();
function show(id,title,content,add=true){
  if(!sheet.open){
    focusBefore=document.activeElement.closest('[data-act]')?.dataset.act;
    trail=[];
  }else if(add && screenId!==id){
    if(trail.includes(id)) trail=trail.slice(0,trail.indexOf(id));
    else trail.push(screenId);
  }
  screenId=id;
  sheet.innerHTML=`<div class="toolbar">${trail.length?sq('back','back','Volver|Back'):''}<h2 id="heading" tabindex="-1">${title}</h2>${sq('close','x','Cerrar|Close')}</div><div class="inside">${content}</div>`;
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  sheet.querySelector(id==='search'?'input':'h2').focus({preventScroll:true});
}
function close(){
  sheet.close();
  sheet.replaceChildren();
  screenId='';
  trail=[];
  const triggers=[...root.querySelectorAll('[data-act]')].filter(el=>el.offsetWidth && el.dataset.act===focusBefore);
  if(!document.activeElement.closest('#root'))triggers[0]?.focus({preventScroll:true});
}
function back(){
  if(!trail.length)return close();
  const prior=trail.pop();
  screenId=prior;
  openView(prior);
}
sheet.oncancel=e=>{e.preventDefault();back()};
sheet.onclick=e=>{
  if(e.target===sheet){
    const r=sheet.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
  }
};
function field(key,title,options,selected){
  return `<fieldset><legend>${t(title)}</legend>${options.map(([value,text])=>`<label class="choice"><input type="radio" name="${key}" value="${value}" ${value===selected?'checked':''}>${t(text)}</label>`).join('')}</fieldset>`;
}
function picker(){
  show('course',name('course'),`<form id="pick">
    ${field('year','Año|Year',[1,2,3,4,5,6].map(y=>[y,String(y)]),pref.year)}
    ${field('division','División|Division',[['A','A'],['B','B']],pref.division)}
    ${field('shift','Turno|Shift',[['M','Mañana|Morning'],['T','Tarde|Afternoon']],pref.shift)}
    <div id="groups"></div><small>${t('Datos de ejemplo. La elección se guarda en este navegador si lo permite.|Sample data. Your choice is saved in this browser when available.')}</small>
    <button type="submit" class="primary">${t('Ver mi horario|Show my timetable')}${ico('arrow')}</button></form>`);
  const form=sheet.querySelector('form');
  function groups(){
    const {year,group}=form.elements;
    const options=pairs[year.value];
    sheet.querySelector('#groups').innerHTML=options?field('group','Grupo de Contraturno|Off-shift group',
      options.map((v,i)=>[i+1,(i+1)+' · '+t(v)]),Number(group?.value||pref.group)):'';
  }
  groups();
  form.onchange=e=>{if(e.target.name==='year')groups()};
  form.onsubmit=e=>{
    e.preventDefault();
    const values=new FormData(form);
    Object.assign(pref,{year:+values.get('year'),division:values.get('division'),shift:values.get('shift'),group:+values.get('group')||1});
    remember();
    render();
    if(['schedule','week','calendar','avisos','exams'].includes(trail.at(-1)))back();
    else{close();window.scrollTo(0,0)}
  };
}
function timetable(week){
  const tabs=days.map((day,i)=>`<button data-act="day-${i}" class="tab" aria-pressed="${!week&&chosenDay===i}" aria-label="${t(day)} ${8+i}">${t(day).slice(0,3)}<b>${i+8}</b></button>`).join('');
  const view=week?'schedule':'week';
  const head=`<div class="between">${courseButton()}</div><div class="tabs">${tabs}</div>
    <div class="between"><b>${week?t('8 al 12 de marzo|8–12 March'):t(days[chosenDay])+' '+date(8+chosenDay)}</b>${btn(view,week?t('Hoy|Today'):t('Ver semana|View week'))}</div>`;
  const list=days.map((day,i)=>{
    if(!week && chosenDay!==i)return '';
    const rows=periods(i).map(r=>{
      const active=i===TODAY&&now()>=r.start&&now()<r.end;
      const extra=[active?t('Ahora|Now'):'',r.kind==='group'?'Contraturno · '+t('Grupo |Group ')+pref.group:'',r.room].filter(Boolean).join(' · ');
      return `<div class="period${active?' now':''}"><time>${range(r)}</time><div><strong>${r.topic}</strong>${extra?'<small>'+extra+'</small>':''}</div></div>`;
    }).join('');
    return (week?`<h3>${t(day)} ${date(i+8)}</h3>`:'')+rows;
  }).join('');
  show(week?'week':'schedule',name('schedule'),head+list+`<small>${t('Semana de ejemplo · Marzo de 2027|Sample week · March 2027')}</small>`, !['week','schedule'].includes(screenId));
}
function timePicker(){
  const times=[[420,'Antes de clases|Before school'],[580,'En clase|In class'],[615,'Recreo|Break'],[890,'Contraturno|Off-shift class'],[1120,'Fin del día|End of day']];
  show('time',name('time'),`<p>${t('Probá el miércoles 10 de marzo de 2027. Los horarios, avisos y noticias son ejemplos. El reloj avanza mientras tenés abierta la página.|Explore Wednesday 10 March 2027. Times, notices and stories are examples. The clock runs while the page is open.')}</p>
    <h3>${t('Probá otro momento|Try another time')}</h3>
    ${times.map(([n,label])=>row('minute-'+n,seal('clock'),clock(n),pref.shift==='M'&&(n!==890||pref.year>=5)?t(label):n===420||n===1120?t(label):t('Ver horario|View timetable'))).join('')}`);
}
function search(){
  const targets=[...['schedule','week','course','avisos','news','calendar','exams','about','contact','faq'].map(id=>[id,id==='week'?t('Semana|Week'):name(id),'']),
    ...notices().map((r,i)=>['notice-'+i,r.title,r.body]),
    ...agenda().map((r,i)=>['event-'+i,t(r.title),r.place+' · '+date(r.day)]),
    ...stories.map((r,i)=>['story-'+i,t(r.title),r.body]),
    ...days.flatMap((d,i)=>periods(i).filter(r=>r.kind!=='break').map(r=>['findday-'+i,r.topic,t(d)+' · '+hours(r)]))];
  show('search',name('search'),`<label class="searchbox">${ico('search')}<input type="search" placeholder="${t('Materia, fecha o noticia|Subject, date or story')}" aria-label="${name('search')}"></label><div id="hits" aria-live="polite"></div>`);
  const input=sheet.querySelector('input');
  const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function results(){
    const terms=norm(input.value.trim()).split(/\s+/);
    const hits=input.value.trim()?targets.filter(([id,a,b])=>terms.every(w=>norm(a+' '+b).includes(w))):targets.slice(0,6);
    sheet.querySelector('#hits').innerHTML=hits.map(([id,a,b])=>row(id,'',a,id.startsWith('findday')?b:'')).join('')||
      `<p>${t('No encontramos coincidencias.|No matches found.')}</p>`;
  }
  input.oninput=results;
  input.onkeydown=e=>{if(e.key==='Enter')sheet.querySelector('#hits button')?.click()};
  results();
}
function openView(id){
  const [kind,n]=id.split('-');
  if(kind==='event'){
    const e=agenda()[n];
    show(id,e.exam?name('exams'):name('calendar'),`<article><div class="meta">${ico('calendar')}${date(e.day)} · ${e.time}</div><h2>${t(e.title)}</h2><div class="meta">${ico('pin')}${e.place} · ${className()}</div><p>${t(e.text)}</p></article>`);
  }else if(kind==='notice'){
    const r=notices()[n];
    show(id,name('avisos'),`<article><div class="meta">${ico('avisos')}${r.meta}</div><h2>${r.title}</h2><p>${r.body}</p>${btn('avisos',t('Ver todos los avisos|All notices')+ico('arrow'),'primary')}</article>`);
  }else if(kind==='story'){
    const s=stories[n];
    show(id,name('news'),`<article><small>${date(s.day)} · ${t(s.by)}</small><h2>${t(s.title)}</h2>${illustration(s.art)}<p>${t(s.body)}</p><p>${t(s.more)}</p></article>`);
  }else if(kind==='findday'||kind==='day'){
    chosenDay=+n;
    timetable(false);
    if(kind==='day')sheet.querySelector('[data-act="day-'+n+'"]').focus({preventScroll:true});
  }else if(kind==='minute'){
    base=+n;started=Date.now();lastMinute=base;
    close();render();window.scrollTo(0,0);
  }else switch(id){
    case 'back':return back();
    case 'close':return close();
    case 'home':close();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});break;
    case 'course':return picker();
    case 'time':return timePicker();
    case 'schedule':chosenDay=TODAY;return timetable(false);
    case 'week':return timetable(true);
    case 'search':return search();
    case 'menu':
      show(id,name('menu'),btn('lang',ico('world')+(es()?'English':'Español'),'outline')+
        ['course','schedule','calendar','exams','news','avisos','about','contact','faq'].map(k=>row(k,ico(k==='course'?'academic':k),name(k))).join(''));break;
    case 'lang':
      pref.lang=es()?'en':'es';remember();render();
      if(sheet.open)close();
      else root.querySelector('.language').focus({preventScroll:true});
      break;
    case 'news':show(id,name(id),stories.map(newsRow).join(''));break;
    case 'avisos':show(id,name(id),notices().map(noticeRow).join(''));break;
    case 'calendar':case 'exams':
      show(id,name(id),`<small>${t('Marzo de 2027|March 2027')} · ${className()} · ${shift()}</small>`+agenda().map((e,i)=>id==='calendar'||e.exam?eventRow(e,i):'').join(''));break;
    case 'account':
      show(id,name(id),`<p>${t('En el portal, este botón abre el acceso del personal. Esta maqueta funciona sin conexión y no pide contraseñas.|On the portal, this button opens staff sign-in. This preview works offline and never asks for passwords.')}</p>`+btn('home',t('Volver al inicio|Back to home'),'primary'));break;
    case 'about':case 'contact':
      show(id,name(id),`<div class="line"><span class="crest"></span><h3>IPEM 187<br>José Américo Malanca</h3></div><div class="meta">${ico('pin')}Córdoba, Argentina</div><p>${id==='about'?t('Orientación en Economía y Administración.|Economics and Administration programme.'):t('En esta maqueta no se incluyen teléfonos ni correos sin confirmar. Consultá los canales oficiales de la escuela.|This preview omits unverified phone numbers and email addresses. Please use the school’s official channels.')}</p>`);break;
    case 'faq':
      show(id,name(id),[
        ['¿Cómo cambio mi curso?|How do I change my class?','Tocá el curso debajo de la fecha. Elegí año, división, turno y, si corresponde, grupo de Contraturno.|Tap your class below the date. Choose year, division, shift and, where applicable, off-shift group.'],
        ['¿Por qué la hora es diferente?|Why is the time different?','Esta maqueta usa una hora de ejemplo. Tocá el reloj de arriba para cambiarla.|This preview uses a sample time. Tap the clock at the top to change it.'],
        ['¿Necesito una cuenta?|Do I need an account?','Podés consultar horarios, noticias y avisos sin registrarte.|You can read timetables, news and notices without signing in.']
      ].map(([question,answer])=>`<details><summary>${t(question)}</summary><p>${t(answer)}</p></details>`).join(''));break;
  }
}
document.addEventListener('click',e=>{
  const action=e.target.closest('[data-act]');
  if(action)openView(action.dataset.act);
});
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!sheet.open){e.preventDefault();search()}
});
render();
setInterval(()=>{
  if(lastMinute===now())return;
  lastMinute=now();
  root.querySelector('[data-act=time]').innerHTML=timeLabel();
  const focus=document.activeElement.closest('#today button')?.dataset.act;
  document.querySelector('#today').innerHTML=book();
  if(focus)root.querySelector('[data-act="'+focus+'"]').focus({preventScroll:true});
  if(screenId==='schedule'||screenId==='week'){
    const scroll=sheet.scrollTop;
    const active=document.activeElement.dataset.act;
    timetable(screenId==='week');
    sheet.scrollTop=scroll;
    if(active)sheet.querySelector('[data-act="'+active+'"]')?.focus({preventScroll:true});
  }
},1000);
