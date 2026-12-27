// One visibility decision for navigation, shortcuts, search and direct links.
const pages={schedule:'schedule',calendar:'calendar',exams:'exams',news:'news',
  avisos:'announcements',about:'about',contact:'contact',faq:'faq'};
const defaults={short:'IPEM 187',name:'José Américo Malanca',city:'Córdoba, Argentina',
  mode:'prototype',sections:{},logo:''};
let current=defaults;
export const visible=key=>current.mode!=='maintenance' && current.sections[key]!==false;
export const siteName=()=>current.short;
export const publicMode=()=>current.mode==='public';
export const waiting=()=>document.body.classList.contains('site-pending');

export function publicSite({element,tr}){
  const main=byId('home');
  const hero=main.querySelector('.hero');
  const offline=element('section','','maintenance wrap');
  const notice=element('p');
  const title=element('h1');
  const entry=element('button','','open-staff btn secondary');
  entry.onclick=()=>document.querySelector('.top-entry').click();
  const flight=byId('paper-flight').content.cloneNode(true);
  offline.append(flight,title,notice,entry);
  offline.hidden=true;
  main.before(offline);
  const profile=element('p','','school-orientation');
  byId('about').querySelector('.page-title').after(profile);
  const empty=element('p','','no-contact');
  byId('contact').append(empty);
  const originalTitle=document.title;
  const crest=document.querySelector('link[rel="icon"]');
  const originalIcon=crest.href;
  const defaultTop=document.querySelector('[data-i18n=topline]').innerHTML;
  const originalFooter=document.querySelector('.copyright').innerHTML;
  function route(){
    const id=location.hash.slice(1);
    const page=byId(id)?.closest('.page')?.id;
    const special=/^(event-|date-|month$)/.test(id)?'calendar':id.startsWith('story-')?'news':
      id.startsWith('notice-')?'avisos':id.startsWith('faq-')?'faq':'';
    if(!id||id==='home'||(!special||visible(special))&&!Object.entries(pages).some(
      ([key,value])=>!visible(key)&&(page===value||id===value)))return;
    try {history.replaceState(null,'','#home')} catch {location.hash='home'}
    return true;
  }
  window.addEventListener('hashchange',()=>{if(route())displayPage()});
  function translate(){
    title.textContent=tr('Sitio en mantenimiento','Site under maintenance');
    notice.textContent=current['message_'+tr('es','en')]||'';
    const orientation=current['profile_'+tr('es','en')];
    profile.textContent=[current.number?'N° '+current.number:'',orientation].filter(Boolean).join(' · ');
    profile.hidden=!profile.textContent;
    empty.textContent=tr('Todavía no se publicaron datos de contacto.','Contact details have not been published yet.');
  }
  byId('langBtn').addEventListener('click',translate);
  function apply(value){
    if(value?.sections)current={...defaults,...value};
    const maintenance=current.mode==='maintenance';
    const full=current.short+' '+current.name;
    const body=document.body;
    body.classList.remove('site-pending');
    body.classList.toggle('site-maintenance',maintenance);
    body.classList.toggle('site-public',publicMode());
    offline.hidden=!maintenance;
    const logo=/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(current.logo)?current.logo:null;
    if(logo)document.documentElement.style.setProperty('--crest','url("'+logo+'")');
    else document.documentElement.style.removeProperty('--crest');
    crest.href=logo||originalIcon;
    const set=(selector,text)=>document.querySelectorAll(selector).forEach(node=>node.textContent=text);
    set('header .brand strong,#staff .staff-head small,.rail-school b',current.short);
    set('header .brand div>span,.rail-school div>span',current.name);
    set('.foot-brand strong,[data-i18n=aboutDesc],[data-i18n=contactHeading]',full);
    set('[data-i18n=footerText]',current.city);
    const place=hero.querySelector('.course-place');
    place.lastChild.textContent=current.city;
    const topline=document.querySelector('[data-i18n=topline]');
    const footer=document.querySelector('.copyright');
    if(publicMode()){
      topline.textContent='School 2.0';
      footer.textContent='School 2.0 · '+current.short;
    }else{
      topline.innerHTML=defaultTop;
      footer.innerHTML=originalFooter;
      footer.firstChild.textContent='School 2.0 · '+current.short+' · ';
    }
    if(!document.querySelector('.story-reader[open]'))document.title=current.short===defaults.short?originalTitle:'School 2.0 | '+current.short;
    for(const [key,id] of Object.entries(pages)){
      const off=!visible(key);
      byId(id).toggleAttribute('data-off',off);
      document.querySelectorAll('a[href="#'+id+'"]').forEach(link=>link.toggleAttribute('data-off',off));
    }
    hero.classList.toggle('no-timetable',!visible('schedule'));
    main.querySelector('.feed').closest('section').toggleAttribute('data-off',!visible('news'));
    byId('agenda').closest('section').toggleAttribute('data-off',!visible('calendar'));
    main.querySelectorAll('.notice-banner,.course-notices').forEach(el=>el.toggleAttribute('data-off',!visible('avisos')));
    const links=document.querySelectorAll('.mobile-dock a:not([data-off])');
    const dock=document.querySelector('.mobile-dock');
    dock.style.gridTemplateColumns='repeat('+links.length+',1fr)';
    dock.toggleAttribute('data-off',links.length<=1);
    if(route())displayPage();
    translate();
  }
  return {apply};
}
