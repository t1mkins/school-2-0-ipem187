import {placeholder} from './loading.js';
import {today, dateLabel, eventOrder} from './plan-public.js';

const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const years = ['1','2','3','4','5','6'];
export const examGroup = id => id.length===2 ? groupLabel(id) :
  document.documentElement.lang==='en' ? 'Year '+id : id+'° Año';
export const examGroups = () => years.flatMap(y=>[y,...classes.filter(k=>k[0]===y)]).map(k=>[k,examGroup(k)]);
export const examShift = (s,tr) => s==='*' ? tr('Ambos turnos','Both shifts') : label('turn'+s);
const matchesCourse = (r,c) => c.group.startsWith(r.group) && (r.shift==='*' || r.shift===c.shift);
export const past = item => item.date<today();
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export const duplicate = (a,b) => ['date','time','group','shift'].every(k=>a[k]===b[k]) &&
  fold(a.title_es)===fold(b.title_es);

// One row per sitting. Accept pasted spreadsheet columns and semicolon-delimited text.
export function parseBatch(text,rows,tr) {
  const result=[];
  for (const [i,line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const values=line.split(line.includes('\t')?'\t':';').map(v=>v.trim());
    const [date,time,group,shift,title_es,title_en,room='',teacher='']=values;
    const fail=msg=>{throw new Error(tr('Fila ','Row ')+(i+1)+' · '+msg)};
    if (values.length<6 || values.length>8 || !title_es || !title_en || title_es.length>120 ||
        title_en.length>120 || room.length>40 || teacher.length>160)
      fail(tr('Revisá las columnas y los dos nombres de la materia.','Check the columns and both subject names.'));
    const stamp=Date.parse(date+'T12:00:00Z');
    if (!/^20\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(stamp) ||
        new Date(stamp).toISOString().slice(0,10)!==date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      fail(tr('Fecha u hora inválida.','Invalid date or time.'));
    if (!/^[1-6][AB]?$/.test(group) || !['M','T','*'].includes(shift))
      fail(tr('Revisá el curso y el turno.','Check year, division and shift.'));
    if (group.length===2 && !classes.includes(group))
      fail(tr('Esta división está oculta en Configuración.','This division is hidden in Settings.'));
    if(!fitsClass({group,shift}))
      fail(tr('El turno no corresponde al curso.','The shift does not match this class.'));
    const row={id:newId(),date,time,group,shift,title_es,title_en,room,teacher};
    if (rows.some(r=>duplicate(r,row)) || result.some(r=>duplicate(r,row)))
      fail(tr('La mesa está repetida.','Duplicate exam.'));
    result.push(row);
    if (result.length+rows.length>2000) fail(tr('Máximo de 2000 mesas.','Maximum of 2,000 exams.'));
  }
  if (!result.length) throw new Error(tr('Pegá al menos una fila.','Paste at least one row.'));
  return result;
}

export function examBoard({element,icon,tr,course}) {
  const page=byId('exams');
  const main=element('div','','exam-board');
  page.append(main);
  const teaser=element('a','','exam-jump wrap');
  teaser.href='#exams';
  document.querySelector('#home .quick').after(teaser);
  let source, archive=false, search='', date='', group=course.selected?'mine':'';
  const list=element('div','','exam-list');
  const count=element('h2');
  count.setAttribute('aria-live','polite');
  const subject=r=>r[tr('title_es','title_en')];
  function addField(parent,name,caption,type) {
    const wrap=element('label',caption);
    const node=element(type==='select'?'select':'input');
    if (type!=='select') node.type=type;
    node.name=name;
    wrap.append(node);
    parent.append(wrap);
    return node;
  }
  function row(r,first) {
    const line=element('article','',first?'exam-next':'');
    line.dataset.exam=r.id;
    const stamp=element('time','','exam-stamp');
    stamp.dateTime=r.date+'T'+r.time+'-03:00';
    stamp.append(element('b',Number(r.date.slice(-2))),element('span',dateLabel(r.date,{month:'short'})));
    const copy=element('div');
    const when=dateLabel(r.date,{weekday:'long',year:'numeric',day:'numeric',month:'long'});
    copy.append(element('small',when+' · '+r.time),element('h3',subject(r)),
      element('p',examGroup(r.group)+' · '+examShift(r.shift,tr)));
    if (r.room || r.teacher) copy.append(element('p',[r.room && label('thRoom')+' '+r.room,r.teacher].filter(Boolean).join(' · '),'exam-room'));
    line.append(stamp,copy);
    return line;
  }
  function draw() {
    const q=fold(search);
    const shown=(source||[]).filter(r=>past(r)===archive && (!date || date===r.date) &&
      (!group || (group==='mine'? course.selected && matchesCourse(r,course.selected) :
        r.group.startsWith(group) || group.startsWith(r.group))) &&
      (!q || [r.title_es,r.title_en].some(s=>fold(s).includes(q))));
    if (archive) shown.reverse();
    count.textContent=(archive?tr('Archivo','Archive'):tr('Próximas mesas','Upcoming exams'))+' · '+shown.length;
    list.replaceChildren(...shown.map((r,i)=>row(r,!archive && i===0)));
    if (shown.length) return;
    const filtered=group || q || date;
    const empty=element('div','','exam-empty');
    empty.append(icon('exams'),element('p',filtered?tr('No hay mesas con estos filtros.','No exams match these filters.'):
      archive?tr('Todavía no hay mesas anteriores.','There are no past exams yet.'):
      tr('No hay próximas mesas publicadas.','No upcoming exams have been published.')));
    if (filtered) {
      const reset=element('button',tr('Ver todos los cursos y fechas','Show all classes and dates'),'text-link');
      reset.onclick=()=>{group=search=date='';render()};
      empty.append(reset);
    }
    list.append(empty);
  }
  function render() {
    const intro=element('div','','page-title');
    intro.append(element('h1',tr('Mesas de examen','Exam dates')),
      element('p',tr('Fechas y horarios de Córdoba.','Dates and times in Córdoba.')));
    const saved=course.selected;
    const next=source && source.find(r=>!past(r) && (!saved || matchesCourse(r,saved)));
    const brief=element('div');
    brief.append(element('strong',tr('Mesas de examen','Exam dates')));
    if (next) brief.append(element('span',dateLabel(next.date,{day:'numeric',month:'short'})+' · '+next.time+' · '+subject(next)));
    teaser.replaceChildren(icon('exams'),brief,icon('arrow'));
    teaser.onclick=()=>{archive=false;group=course.selected?'mine':'';search=date='';render()};
    main.replaceChildren(intro);
    if (source===undefined) {
      main.append(placeholder(tr('Consultando las mesas…','Checking exam dates…')));
      return;
    }
    if (source===false) {
      main.append(element('p',tr('No se pudieron cargar las mesas.','Exam dates could not be loaded.')));
      const retry=element('button',tr('Reintentar','Retry'),'text-link');
      retry.onclick=()=>location.reload();
      main.append(retry);
      return;
    }
    const tabs=element('div','','exam-tabs');
    for (const [which,name] of [[false,tr('Próximas','Upcoming')],[true,tr('Archivo','Archive')]]) {
      const b=element('button',name,'btn');
      b.setAttribute('aria-pressed',String(archive===which));
      b.onclick=()=>{archive=which;date='';render();main.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
      tabs.append(b);
    }
    const fields=element('div','','exam-filters');
    const input=addField(fields,'subject',tr('Materia','Subject'),'search');
    input.placeholder=tr('Buscar materia','Search subjects');
    input.value=search;
    input.oninput=()=>{search=input.value;draw()};
    const select=addField(fields,'course',tr('Curso','Class'),'select');
    select.add(new Option(tr('Todos','All classes'),''));
    if (saved) select.add(new Option(tr('Mi curso','My class')+' · '+saved.group,'mine'));
    for (const [k,name] of examGroups()) select.add(new Option(name,k));
    select.value=group;
    select.onchange=()=>{group=select.value;draw()};
    const calendar=addField(fields,'date',tr('Fecha','Date'),'date');
    calendar.value=date;
    calendar.onchange=()=>{date=calendar.value;draw()};
    const reset=element('button',tr('Limpiar filtros','Clear filters'),'text-link');
    reset.onclick=()=>{group=date=search='';render()};
    const heading=element('div','','exam-heading');
    heading.append(count,reset);
    main.append(tabs,fields,heading,list);
    draw();
  }
  const follow=()=>{group=course.selected?'mine':'';render()};
  byId('langBtn').addEventListener('click',render);
  let day=today();
  function rollover() { if (today()!==day) {day=today();render()} }
  document.addEventListener('visibilitychange',rollover);
  setInterval(rollover,60000);
  render();
  return {follow,
    get published(){return source || []},
    reveal(item){
      archive=past(item);
      group=item.group;
      date=item.date;
      search='';
      render();
      return Array.from(list.children).find(node=>node.dataset.exam===item.id);
    },
    apply(rows) {
      if(group.length===2 && !classes.includes(group))group='';
      source=Array.isArray(rows)?rows.filter(fitsClass).sort(eventOrder):rows===false?false:[];
      render();
    }
  };
}
