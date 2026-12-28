import {placeholder} from './loading.js';
// The same category keys are used by the editor, public page and search.
export const topics=tr=>({
  schedule:tr('Horarios','Timetable'), exams:tr('Exámenes','Exams'),
  portal:'Portal', school:tr('La escuela','School')
});
const symbols={schedule:'schedule',exams:'exams',portal:'faq',school:'about'};

export function faqPage({element,icon,tr}) {
  const page=byId('faq');
  const content=element('div','','faq-content');
  page.append(content);
  const link=element('a','','faq-link');
  link.href='#faq';
  link.dataset.page='faq';
  const name=()=>tr('Preguntas frecuentes','Frequently asked questions');
  link.append(icon('faq'),element('span','FAQ','faq-short'),element('span',name(),'faq-long'));
  byId('nav').append(link);
  // The original page router runs before this connected section registers its tab.
  if (location.hash==='#faq') displayPage();
  let rows,filter='',opened=null;
  const target=()=>rows && rows.find(r=>'#faq-'+r.id===location.hash);
  function resetLink() {
    if (location.hash.startsWith('#faq-')) {
      try { history.replaceState(null,'','#faq'); } catch { location.hash='faq'; }
    }
  }
  function render() {
    for (const a of document.querySelectorAll('.faq-link')) {
      a.title=name();
      a.setAttribute('aria-label',name());
      a.querySelector('.faq-long').textContent=name();
    }
    const heading=element('h1',name());
    content.replaceChildren(heading);
    if (!rows?.length) {
      const message=rows===undefined?tr('Cargando preguntas…','Loading questions…'):
        rows===false?tr('No se pudieron cargar las preguntas.','Questions could not be loaded.'):
        tr('Todavía no hay preguntas publicadas.','No questions have been published yet.');
      content.append(rows===undefined?placeholder(message):element('p',message,'faq-empty'));
      if (rows===false) {
        const retry=element('button',tr('Reintentar','Retry'),'text-link');
        retry.onclick=()=>location.reload();
        content.append(retry);
      }
      return;
    }
    const tabs=element('div','','faq-tabs');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label',tr('Categorías','Categories'));
    const available=Object.entries(topics(tr)).filter(([key])=>rows.some(r=>r.category===key));
    if (!available.some(([key])=>key===filter)) filter='';
    const sections=[];
    const entries=new Map();
    function select(key) {
      filter=key;
      for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.topic===key));
      for (const section of sections) section.hidden=!!key && section.dataset.topic!==key;
    }
    for (const [key,label] of [['',tr('Todo','All')],...available]) {
      const tab=element('button',label);
      tab.dataset.topic=key;
      tab.onclick=()=>{
        resetLink();
        select(key);
        const first=sections.find(s=>!s.hidden).querySelector('details');
        first.open=true;
        opened=first.id;
      };
      tabs.append(tab);
    }
    content.append(tabs);
    for (const [key,label] of available) {
      const section=element('section');
      section.dataset.topic=key;
      const h=element('h2',label);
      h.prepend(icon(symbols[key]));
      section.append(h);
      for (const item of rows.filter(r=>r.category===key)) {
        const entry=element('details');
        entry.id='faq-'+item.id;
        entry.setAttribute('name','school-faq');
        const question=element('summary',item[tr('title_es','title_en')]);
        question.onclick=()=>resetLink();
        entry.ontoggle=()=>{
          if (!entry.isConnected) return;
          if (entry.open) opened=entry.id;
          else if (opened===entry.id) opened='';
        };
        entry.append(question,element('p',item[tr('detail_es','detail_en')]));
        entries.set(entry.id,entry);
        section.append(entry);
      }
      sections.push(section);
      content.append(section);
    }
    select(filter);
    const current=target();
    const active=current?entries.get('faq-'+current.id):entries.get(opened);
    if (active && !active.parentElement.hidden) active.open=true;
    else if (opened===null) sections[0].querySelector('details').open=true;
  }
  function reveal(item) {
    if (filter && filter!==item.category) {filter='';render()}
    const entry=byId('faq-'+item.id);
    if (!entry) return;
    entry.open=true;
    opened=entry.id;
  }
  window.addEventListener('hashchange',()=>{
    const row=target();
    if (row) reveal(row);
  },true);
  byId('langBtn').addEventListener('click',render);
  render();
  return {
    get published(){return rows || []},
    reveal,
    apply(data) {
      rows=Array.isArray(data)?data:data===false?false:[];
      if (target()) filter='';
      render();
      if (location.hash.startsWith('#faq-') && !document.querySelector('dialog[open]')) {
        if (!target()) resetLink();
        displayPage();
      }
    }
  };
}
