import {visible,waiting} from './site.js';
import {topics} from './faq.js';
import {schoolClock, eventId} from './plan-public.js';
import {examGroup, examShift} from './exams.js';

const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const join=parts=>parts.filter(Boolean).join(' · ');

// Use the same filters as the public timetable, without changing Mi curso.
function showLesson(row) {
  byId('classSelect').value=row.group;
  byId('daySelect').value=String(row.day);
  shift=row.shift;
  view='detail';
  const subgroup=byId('subgroupSelect');
  subgroup.dataset.scope='';
  renderSchedule();
  if (row.kind==='contraturno' && subgroup.value!==row.subgroup) {
    subgroup.value=row.subgroup;
    renderSchedule();
  }
  const visible=schedule.filter(r=>r.group===row.group && r.day===row.day && r.shift===row.shift &&
    (!subgroup.value || r.kind!=='contraturno' || r.subgroup===subgroup.value));
  const index=visible.indexOf(row);
  return (byId('scheduleCards').getClientRects().length
    ? document.querySelectorAll('#scheduleCards .lesson-card')
    : document.querySelectorAll('#scheduleTable tbody tr'))[index];
}

// Only the public views supply data. Build an in-memory index for this dialog
// session and discard it on close. No requests, persistence or HTML parsing.
export function portalSearch({faq,element,icon,tr,course,publicPlanner,exams,board,reader,dateFor,news,feedStatus}) {
  const modal=element('dialog','','portal-search');
  const top=element('div','','find-top');
  const heading=element('h2');
  heading.id='find-title';
  modal.setAttribute('aria-labelledby',heading.id);
  const field=element('div','','find-field');
  const input=element('input');
  input.type='search';
  input.maxLength=100;
  input.autocomplete='off';
  input.spellcheck=false;
  input.enterKeyHint='search';
  input.autofocus=true;
  input.setAttribute('aria-controls','find-results');
  const results=element('div','','find-results');
  results.id='find-results';
  const status=element('p','','find-status');
  status.setAttribute('role','status');
  const note=element('p','','find-note');
  function control(cls,action) {
    const b=element('button','',cls);
    b.type='button';
    b.onclick=action;
    return b;
  }
  const trigger=control('find-trigger',open);
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-keyshortcuts','/');
  trigger.append(icon('search'));
  document.querySelector('.nav-actions').prepend(trigger);
  const close=control('find-close',()=>modal.close());
  close.append(element('span','×'),icon('back'));
  const clear=control('find-clear',()=>{category='';setQuery('')});
  clear.textContent='×';
  field.append(icon('search'),input,clear);
  top.append(heading,close,field,note);
  modal.append(top,status,results);
  document.body.append(modal);
  let groups=[],category='',limit=20;
  const names=()=>({
    schedule:tr('Horarios','Timetable'),exams:tr('Exámenes','Exams'),news:tr('Noticias','News'),
    avisos:tr('Avisos','Notices'),calendar:tr('Calendario','Calendar'),faq:tr('Preguntas frecuentes','Frequently asked questions')
  });
  function translate() {
    heading.textContent=tr('Buscar en el portal','Search the portal');
    trigger.title=heading.textContent;
    trigger.setAttribute('aria-label',heading.textContent);
    input.setAttribute('aria-label',tr('Buscar','Search'));
    input.placeholder=tr('Materia, curso o palabra clave','Subject, class or keyword');
    close.setAttribute('aria-label',tr('Cerrar','Close'));
    clear.setAttribute('aria-label',tr('Borrar búsqueda','Clear search'));
  }
  function buildIndex() {
    const now=schoolClock(), mine=course.selected;
    const weekday=(new Date(now.date+'T12:00:00Z').getUTCDay()+6)%7;
    const dateFormat=new Intl.DateTimeFormat(tr('es-AR','en-GB'),{timeZone:'UTC',dateStyle:'medium'});
    const date=d=>dateFormat.format(new Date(d+'T12:00:00Z'));
    const offline=!navigator.onLine;
    const unavailable=publicPlanner.status==='error' || feedStatus()==='error' || board.status==='error';
    const loading=[publicPlanner.status,feedStatus(),board.status].includes('loading');
    note.textContent=offline?tr('Sin conexión · Solo datos guardados','Offline · Saved data only'):
      publicPlanner.status==='cached'?tr('Se usa una copia guardada de la agenda.','Using a saved copy of the planner.'):
      unavailable?tr('Algunas secciones no se pudieron cargar.','Some sections could not be loaded.'):
      loading?tr('Cargando secciones…','Loading sections…'):'';
    note.hidden=!note.textContent;
    groups=Object.entries(names()).map(([key,name])=>({key,name,rows:[]}));
    const [lessons,tests,stories,notices,events,questions]=groups;
    const add=(group,row,meta,extra=[],order='',personal=false)=>{
      const c=row.content || row;
      const title=c[tr('title_es','title_en')] || c.title_es || c.title_en;
      const text=fold([c.title_es,c.title_en,c.body_es,c.body_en,c.detail_es,c.detail_en,meta,
        c.group,c.teacher,c.room,c.date,...extra].filter(Boolean).join(' '));
      group.rows.push({row,title,meta,text,order,personal});
    };
    const matches=r=>!!mine && mine.group.startsWith(r.group) && (r.shift==='*' || r.shift===mine.shift) &&
      (r.kind!=='contraturno' || !mine.subgroup || r.subgroup===mine.subgroup);
    const room=r=>r.room && label('thRoom')+' '+r.room;
    for (const r of publicPlanner.lessons) {
      const delta=(r.day-weekday+7)%7;
      const order=(delta===0 && r.end<=now.time?7:delta)+r.start;
      const mark=r.kind==='contraturno'?label('subgroup')+' '+r.subgroup:'';
      add(lessons,r,join([groupLabel(r.group),label('turn'+r.shift),mark,label('days')[r.day],r.time,room(r)]),
        [r.kind==='contraturno' && label('contraturno')],order,matches(r));
    }
    for (const r of exams.published) {
      if (r.date<now.date) continue;
      add(tests,r,join([examGroup(r.group),examShift(r.shift,tr),date(r.date),r.time,room(r)]),[],r.date+r.time,matches(r));
    }
    if (!offline) {
      for (const r of news()) add(stories,r,dateFor(r));
      for (const r of board.active) {
        const c=r.content;
        if ((c.ends && c.ends<now.date) || c.starts>now.date) continue;
        const audience=c.audience;
        const audienceLabel=audience==='all'?tr('Toda la escuela','Whole school'):
          ['M','T'].includes(audience)?label('turn'+audience):examGroup(audience);
        add(notices,r,join([audienceLabel,date(c.starts)]),[audience]);
      }
    }
    const categories=topics(tr);
    for (const r of faq.published) add(questions,r,categories[r.category]);
    for (const r of publicPlanner.events) {
      const past=r.date<now.date;
      add(events,r,join([date(r.date),r.time]),[],past?'1'+(99999999-Number(r.date.replaceAll('-',''))):'0'+r.date+r.time);
    }
    groups=groups.filter(group=>visible(group.key));
    if(category&&!visible(category))category='';
    for (const group of [lessons,tests,events]) group.rows.sort((a,b)=>
      Number(b.personal)-Number(a.personal) || a.order.localeCompare(b.order));
  }
  function go(key,row) {
    if(!visible(key))return;
    modal.close();
    if (key==='news') {
      reader.linkFor(row,false).click();
      return;
    }
    if (key==='avisos') board.reveal(row.content);
    const targetId={faq:'faq-'+row.id,calendar:eventId(row),avisos:'notice-'+row.id};
    const hash='#'+(targetId[key] || key);
    if (location.hash!==hash) {
      try {history.pushState(null,'',hash)} catch {location.hash=hash}
    }
    if (key==='faq') faq.reveal(row);
    if (key==='calendar') publicPlanner.revealEvent(row);
    displayPage();
    const target=key==='schedule'?showLesson(row):key==='exams'?exams.reveal(row):byId(hash.slice(1));
    if (!target) return;
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.classList.add('find-target');
    setTimeout(()=>target.classList.remove('find-target'),3200);
    if (key!=='calendar') target.scrollIntoView({block:'center',behavior:reduceMotion.matches?'auto':'smooth'});
  }
  function setQuery(value) {
    input.value=value;
    limit=20;
    draw();
    input.focus();
  }
  function result(key,item,words) {
    const b=control('find-hit',()=>go(key,item.row));
    b.dataset.section=key;
    const copy=element('span');
    const title=element('strong');
    const normalized=fold(item.title);
    const hit=words.find(w=>normalized.includes(w));
    if (hit) {
      const i=normalized.indexOf(hit);
      title.append(item.title.slice(0,i),element('mark',item.title.slice(i,i+hit.length)),item.title.slice(i+hit.length));
    } else title.textContent=item.title;
    copy.append(title);
    if (!hit && words.length) {
      // Show why a result matched even if the term is only in the body.
      const c=item.row.content || item.row;
      const body=(c[tr('body_es','body_en')] || c[tr('detail_es','detail_en')] || c.teacher || '').replace(/\s+/g,' ');
      const plain=fold(body);
      const word=words.find(w=>plain.includes(w));
      if (word) {
        const i=plain.indexOf(word), start=Math.max(0,i-30), end=i+word.length+54;
        const snippet=element('small','','find-snippet');
        snippet.append((start?'…':'')+body.slice(start,i),element('mark',body.slice(i,i+word.length)),
          body.slice(i+word.length,end)+(end<body.length?'…':''));
        copy.append(snippet);
      }
    }
    copy.append(element('small',item.meta));
    if (item.personal) copy.prepend(element('b',tr('Mi curso','My class')));
    b.append(copy,icon('arrow'));
    return b;
  }
  function draw() {
    const words=fold(input.value).trim().split(/\s+/).filter(Boolean);
    results.replaceChildren();
    results.scrollTop=0;
    clear.hidden=!input.value;
    const browse=!words.length && !category;
    if (category) {
      const back=control('find-back',()=>{category='';setQuery(input.value)});
      back.append(icon('back'),tr('Todas las secciones','All sections'));
      results.append(back);
    }
    if (browse) {
      const subjects=new Set();
      for (const group of groups.slice(0,2)) {
        for (const item of group.rows) {
          if (subjects.size===3) break;
          subjects.add(item.title);
        }
      }
      if (subjects.size) {
        const suggestions=element('div','','find-suggestions');
        for (const subject of subjects) {
          const b=control('',()=>setQuery(subject));
          b.textContent=subject;
          suggestions.append(b);
        }
        results.append(suggestions);
      }
    }
    let total=0;
    for (const {key,name,rows} of groups) {
      if (category && key!==category) continue;
      const hits=words.length?rows.filter(item=>words.every(w=>item.text.includes(w))):rows;
      if (!hits.length && !category) continue;
      total+=hits.length;
      const more=control('find-group',()=>{category=key;limit=20;draw();results.querySelector('.find-hit')?.focus({preventScroll:true})});
      const title=element('strong',name);
      more.append(icon(key),title,element('span',String(hits.length)));
      more.dataset.section=key;
      if (browse || (!category && hits.length>3)) more.append(icon('arrow'));
      else more.disabled=true;
      results.append(more);
      if (browse) continue;
      for (const item of hits.slice(0,category?limit:3)) results.append(result(key,item,words));
      if (category && hits.length>limit) {
        const next=control('text-link find-more',()=>{
          const start=limit;
          limit+=20;
          draw();
          results.querySelectorAll('.find-hit')[start]?.focus();
        });
        next.textContent=tr('Ver más','Show more');
        results.append(next);
      }
    }
    status.textContent=browse?tr('Explorá las secciones','Explore sections'):
      total===1?tr('1 resultado','1 result'):total+tr(' resultados',' results');
    if (!total) {
      const empty=element('div','','find-empty');
      empty.append(icon('search'),element('h3',words.length?tr('Sin coincidencias','No matches'):
        tr('Sin publicaciones','No published items')),element('p',words.length?
          tr('Probá con otra palabra o curso.','Try another word or class.'):
          tr('Todavía no hay datos disponibles.','No data is available yet.')));
      results.append(empty);
    }
  }
  function refresh() {
    if (!modal.open) return;
    buildIndex();
    draw();
  }
  // Mobile keyboards can shrink the visual viewport without changing 100dvh.
  function fit() {
    if (!modal.open || !window.visualViewport) return;
    const {height,offsetTop}=window.visualViewport;
    modal.style.setProperty('--find-height',height+'px');
    modal.style.setProperty('--find-top',Math.max(0,offsetTop)+'px');
    modal.classList.toggle('short-view',height<420);
  }
  window.visualViewport?.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('scroll',fit);
  function open() {
    if(waiting()||trigger.closest('.site-maintenance')||document.querySelector('dialog[open]'))return;
    toggleMenu(false);
    translate();
    category='';
    limit=20;
    modal.showModal();
    fit();
    refresh();
    input.select();
  }
  modal.onclose=()=>{
    if (modal.open) return;
    groups=[];
    results.replaceChildren();
  };
  modal.onclick=e=>{if (e.target===modal) {
    const r=modal.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) modal.close();
  }};
  input.oninput=()=>{limit=20;draw()};
  modal.onkeydown=e=>{
    if (e.isComposing) return;
    if (e.key==='Escape') {e.preventDefault();modal.close();return}
    if (e.key==='Enter' && e.target===input) {
      e.preventDefault();
      results.querySelector('.find-hit')?.click();
    }
    if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
    const choices=[input,...results.querySelectorAll('button:not(:disabled)')];
    const index=choices.indexOf(e.target);
    if (index!==-1) {
      e.preventDefault();
      choices[Math.max(0,Math.min(choices.length-1,index+(e.key==='ArrowDown'?1:-1)))].focus();
    }
  };
  document.addEventListener('keydown',e=>{
    if (e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented &&
        !document.querySelector('dialog[open]') && !e.target.closest('input,textarea,select,[contenteditable]')) {
      e.preventDefault();
      open();
    }
  });
  window.addEventListener('offline',refresh);
  window.addEventListener('online',refresh);
  window.addEventListener('hashchange',()=>{if (modal.open) modal.close()});
  byId('langBtn').addEventListener('click',translate);
  translate();
  return {refresh};
}
