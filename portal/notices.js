import {placeholder} from './loading.js';
import {dateLabel} from './plan-public.js';

export function notices({refreshSearch,course:preference,element,icon,tr,supabase,media,tool}) {
  const name=()=>tr('Avisos','Notices');
  const local=(doc,field)=>doc[field+'_'+tr('es','en')];
  const priorities=()=>({
    urgent:tr('Urgente','Urgent'),important:tr('Importante','Important'),
    reminder:tr('Recordatorio','Reminder'),info:tr('Informativo','Information')
  });
  const shifts=(full=true)=>['M','T'].map(id=>{
    const shift=label('turn'+id);
    return [id,full?tr('Turno '+shift.toLowerCase(),shift+' shift'):shift];
  });
  const groups=()=>classes.flatMap(id=>{
    const year=id[0];
    const group=[id,groupLabel(id)];
    return id[1]==='A'?[[year,tr(year+'° Año','Year '+year)],group]:[group];
  });
  const audience=current=>{
    const options=[['all',tr('Toda la escuela','Whole school')],...shifts(),...groups()];
    if(current?.length===2 && !classes.includes(current))
      options.push([current,groupLabel(current)+tr(' · Oculta',' · Hidden')]);
    return options;
  };
  function when(doc) {
    const start=dateLabel(doc.starts,{dateStyle:'medium'});
    if (!doc.ends) return tr('Desde ','From ')+start;
    return doc.ends===doc.starts?start:start+' – '+dateLabel(doc.ends,{dateStyle:'medium'});
  }
  const featured=doc=>doc.pinned || doc.priority==='urgent';
  function select(parent,key,title,options,value) {
    const wrap=element('label',title);
    const box=element('select');
    box.name=key;
    for (const [id,text] of options) box.add(new Option(text,id));
    box.value=value;
    wrap.append(box);
    parent.append(wrap);
    return box;
  }
  function meta(doc) {
    const line=element('div','','notice-meta');
    line.append(element('b',priorities()[doc.priority],'notice-tag '+doc.priority),
      element('span',Object.fromEntries(audience(doc.audience))[doc.audience]));
    return line;
  }
  const page=byId('announcements');
  const intro=page.querySelector('.page-title p');
  const samples=page.querySelector('.listing');
  const panel=element('div','','notice-board');
  const banner=element('div','','notice-banner wrap');
  document.querySelector('#home .hero').after(banner);
  const personal=element('section','','content wrap course-notices');
  personal.hidden=true;
  document.querySelector('#home .home-columns').before(personal);
  page.append(panel);
  let status='loading',items=[],group='',shift='',serial=0,timer,deadline=0;
  // Audience is a filter for public information, never an access restriction.
  const matches=target=>target==='all' || (['M','T'].includes(target)
    ? !shift || shift===target : (!group || target.startsWith(group) || group.startsWith(target)) &&
      (!shift || classTurns(target).includes(shift)));
  const active=()=>items.filter(({content})=>content.audience?.length!==2 || classes.includes(content.audience));
  function render() {
    if(group.length===2 && !classes.includes(group))group='';
    const visibleItems=active();
    refreshSearch();
    samples.hidden=intro.hidden=status!=='missing';
    panel.replaceChildren();
    banner.replaceChildren();
    personal.replaceChildren();
    personal.hidden=true;
    if (status==='missing') return;
    if (status!=='ready') {
      panel.append(status==='loading'?placeholder(tr('Cargando avisos…','Loading notices…')):
        element('p',tr('No se pudieron cargar los avisos.','Notices could not be loaded.')));
      if (status==='error') panel.append(tool('reload',tr('Reintentar','Retry'),load,'text-link'));
      return;
    }
    const chosen=preference.selected;
    const relevant=visibleItems.filter(({content:{audience}})=>!chosen ||
      ['all',chosen.shift,chosen.group,chosen.group[0]].includes(audience));
    const highlights=relevant.filter(row=>featured(row.content));
    const others=chosen?relevant.filter(row=>!featured(row.content)).slice(0,3):[];
    if (others.length) {
      const head=element('div','','section-head');
      const all=element('a',tr('Ver todos','View all'),'text-link');
      all.href='#announcements';
      all.append(icon('arrow'));
      head.append(element('h2',tr('Mis avisos','My notices')),all);
      personal.append(head);
      personal.hidden=false;
    }
    for (const {id,content} of [...highlights,...others]) {
      const link=element('a','','notice-lead');
      link.href='#notice-'+id;
      link.onclick=()=>{
        if (!matches(content.audience)) {
          course.value=turn.value='';
          draw();
        }
      };
      const copy=element('div');
      copy.append(meta(content),element('strong',local(content,'title')));
      link.append(icon('avisos'),copy,icon('arrow'));
      (featured(content)?banner:personal).append(link);
    }
    if (!visibleItems.length) {
      panel.append(element('p',tr('No hay avisos vigentes.','There are no active notices.')));
      return;
    }
    const filters=element('div','','notice-filters');
    const course=select(filters,'course',tr('Curso','Class'),[['',tr('Todos','All')],...groups()],group);
    const turn=select(filters,'shift',tr('Turno','Shift'),[['',tr('Todos','All')],...shifts(false)],shift);
    const list=element('div');
    list.setAttribute('aria-live','polite');
    panel.append(filters,list);
    function draw() {
      group=course.value;
      const turns=classTurns(group);
      for(const option of turn.options)option.hidden=option.disabled=!!option.value && !turns.includes(option.value);
      if(turns.length===1)turn.value=turns[0];
      turn.disabled=turns.length===1;
      shift=turn.value;
      list.replaceChildren();
      for (const {id,content} of visibleItems) {
        if (!matches(content.audience)) continue;
        const card=element('article','','notice-card');
        card.id='notice-'+id;
        const line=meta(content);
        line.append(element('small',when(content)));
        card.append(line,element('h2',local(content,'title')),element('p',local(content,'body')));
        media.feed(card,content,false);
        list.append(card);
      }
      if (!list.childElementCount) list.append(element('p',tr('No hay avisos para esta selección.','No notices match these filters.')));
    }
    course.onchange=turn.onchange=draw;
    draw();
  }
  async function load() {
    const request=++serial;
    clearTimeout(timer);
    if (deadline && Date.now()>=deadline) {items=[];status='loading';render()}
    const {data,error}=await supabase.rpc('get_school_notices');
    if (request!==serial) return;
    status=['PGRST202','42883'].includes(error?.code)?'missing':error?'error':'ready';
    items=data?.items??[];
    const wait=error?60000:Math.max(1,data.seconds??60)*1000;
    deadline=Date.now()+wait;
    timer=setTimeout(load,wait);
    render();
    if (location.hash.startsWith('#notice-')) {
      if (status==='ready' && !byId(location.hash.slice(1))) {
        try { history.replaceState(null,'','#announcements'); } catch {location.hash='announcements'}
      }
      displayPage();
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && deadline && Date.now()>=deadline) load();
  });

  return {load,render,name,local,priorities,audience,when,featured,select,meta,
    get status(){return status},
    get active(){return status==='ready'?active():[]},
    reveal(doc){
      if (!matches(doc.audience)) { group=shift=''; render(); }
    }
  };
}
