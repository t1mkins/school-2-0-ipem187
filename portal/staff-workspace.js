import {searchableText} from './spanish.js';
import {today,dateLabel,eventOrder} from './plan-public.js';

// Only the authenticated workspace calls the private readers. A shared plan or
// school page is one draft, even when its new version clears the entire list.
export function staffWorkspace({element,button,icon,tr,dashboard,sectionNames,titleFor,localized,dateFor,
  edit,preview,publicPlanner,exams,board,faq,read}) {
  const plans=['schedule','calendar','exams','faq'];
  const pages=['about','contact'];
  const names=()=>({...sectionNames(),exams:tr('Mesas de examen','Exams'),
    about:tr('La escuela','Our school'),pending:tr('Borradores','Drafts'),agenda:tr('Agenda','Agenda')});
  const open=(part,id)=>()=>dashboard(part,null,id?{id}:false);
  const title=doc=>titleFor({content:doc});
  const date=row=>[dateLabel(row.date,{day:'numeric',month:'short',year:'numeric'}),row.time].filter(Boolean).join(' · ');
  function symbol(key) {
    const tile=element('span','','panel-symbol');
    tile.append(icon(key));
    return tile;
  }
  function heading(text,target,caption=tr('Ver todo','View all')) {
    const bar=element('div','','list-heading');
    bar.append(element('h2',text));
    if (target) {
      const more=button(caption,open(target));
      more.append(icon('arrow'));
      more.setAttribute('aria-label',caption+' · '+text);
      bar.append(more);
    }
    return bar;
  }
  function link({key,label,hint,action,count},menu=false) {
    const row=button('',action,'jump panel-row'+(menu?' hub-row':''));
    const copy=element('span');
    copy.append(element('span',label,'jump-title'));
    if (hint) copy.append(element('span',hint,'jump-text'));
    row.append(symbol(key),copy);
    if (count!=null) row.append(element('span',String(count),'panel-count'));
    row.append(icon('arrow'));
    return row;
  }
  function upcoming() {
    const rows=[...publicPlanner.events.map(row=>({key:'calendar',row})),
      ...exams.published.map(row=>({key:'exams',row}))];
    const day=today();
    return rows.filter(x=>x.row.date>=day).sort((a,b)=>eventOrder(a.row,b.row)).map(({key,row})=>({
      key,label:title(row),hint:[date(row),row.group].filter(Boolean).join(' · '),action:open(key,row.id)
    }));
  }
  function agenda() {
    const page=element('div','','panel-hub');
    page.append(heading(names().agenda,'academic',names().academic));
    const rows=upcoming();
    page.append(...rows.map(row=>link(row)));
    if (!rows.length) page.append(element('p',tr('Sin próximos eventos ni exámenes publicados.',
      'No upcoming events or exams published.'),'empty-line'));
    return page;
  }
  function hub(part) {
    const academic=part==='academic';
    const labels=names();
    const hints={
      schedule:tr('Clases, recreos, Contraturno y Educación Física','Classes, breaks, off-shift groups and PE'),
      exams:tr('Materias, fechas, aulas y turnos','Subjects, dates, rooms and shifts'),
      calendar:tr('Actividades y fechas importantes','Activities and key dates'),
      news:tr('Publicaciones, borradores y archivo','Published stories, drafts and archive'),
      avisos:tr('Avisos activos, programados y finalizados','Active, scheduled and expired notices'),
      faq:tr('Preguntas y respuestas para las familias','Questions and answers for families'),
      about:tr('Presentación y orientación de la escuela','Introduction and school focus'),
      contact:tr('Canales de atención a las familias','How families can get in touch')
    };
    const counts={calendar:publicPlanner.events.length,exams:exams.published.length,
      schedule:publicPlanner.lessons.length,avisos:board.active.length,faq:faq.published.length};
    const page=element('div','','panel-hub');
    page.append(heading(labels[part],academic?'agenda':null,labels.agenda));
    if (academic) page.append(element('p',tr('Los cambios se guardan como borrador hasta que los publiques.',
      'Changes are saved as a draft until you publish them.'),'team-note'));
    for (const key of academic?['schedule','calendar','exams']:['news','avisos','faq','about','contact']) {
      const item=link({key,label:labels[key],hint:hints[key],count:counts[key]||null,action:open(key)},true);
      item.dataset[pages.includes(key)?'school':key==='news'?'dest':'plan']=key;
      page.append(item);
    }
    page.append(element('h2',tr('Para revisar','To review'),'review-label'),
      link({key:'draft',label:labels.pending,hint:tr('Todos los cambios sin publicar','All unpublished changes'),
        action:open('pending')},true));
    page.lastChild.dataset.dest='pending';
    return page;
  }

  const parts=[...plans,...pages,'avisos'];
  // Reuse the same read-only snapshot for rapid home → search → drafts
  // navigation. Editors always refetch the revision used for their writes.
  let snapshot;
  function reset() { snapshot=null; }
  function load() {
    if (snapshot && snapshot.expires>Date.now()) return snapshot.request;
    const request=Promise.allSettled(parts.map(part=>part==='avisos'?
      read('manage_school_notice',{action:'read'}):
      read(pages.includes(part)?'manage_school_page':'manage_school_plan',{part,action:'read'})));
    snapshot={request,expires:Date.now()+30000};
    return request;
  }
  function collect(groups,results,search=false) {
    const admin=!!results;
    const labels=names();
    const pending=groups.draft.rows.map(row=>({key:'news',label:titleFor(row),action:()=>edit(row),
      hint:tr('Noticia · Borrador','Story · Draft'),doc:row.content}));
    const entries=[];
    const missing=[];
    if (search) for (const part of admin?['news','archive']:['news']) {
      for (const row of groups[part].rows) entries.push({key:part,label:titleFor(row),doc:row.content,
        hint:labels[part]+' · '+dateFor(row),action:()=>admin?edit(null,row):preview(row.content,open('find'))});
    }
    if (!admin) return {pending,entries,missing};
    results.forEach((result,index)=>{
      const key=parts[index];
      if (result.status==='rejected' || !result.value) {
        reset();
        if (result.reason?.code==='42501' || result.reason?.status===401) throw result.reason;
        missing.push(labels[key]);
        return;
      }
      const state=result.value;
      if (key==='avisos') {
        for (const row of state.items) {
          const doc=row.draft??row.published;
          if (!doc) continue;
          (row.draft?pending:entries).push({key,label:title(doc),doc,action:open(key,row.id),
            hint:row.draft?tr('Aviso · Borrador','Notice · Draft'):labels[key]});
        }
        return;
      }
      const data=state.draft??state.published;
      if (state.draft!=null) pending.push({key,label:labels[key],action:open(key),
        hint:tr('Cambios sin publicar','Unpublished changes'),doc:pages.includes(key)?data:null});
      if (!search || !data) return;
      if (pages.includes(key)) {
        if (!state.draft) entries.push({key,label:labels[key],doc:data,action:open(key)});
        return;
      }
      for (const row of data) entries.push({key,label:title(row),doc:row,action:open(key,row.id),
        hint:[labels[key],state.draft && tr('Borrador','Draft'),row.date && date(row),row.group,
          key==='schedule' && label('days')[row.day],row.start,row.subgroup && tr('Grupo ','Group ')+row.subgroup].filter(Boolean).join(' · ')});
    });
    return {pending,entries,missing};
  }
  function warning(missing) {
    return element('p',tr('No se pudo consultar ','Could not load ')+missing.join(', ')+'.','team-note');
  }
  function directory(part,groups,snapshot) {
    const admin=!!snapshot;
    const search=part==='find';
    const page=element('div','','panel-hub');
    const {pending,entries,missing}=collect(groups,snapshot,search);
    const caption=search?tr('Buscar en el panel','Search the panel'):tr('Centro de borradores','Draft centre');
    page.append(heading(caption));
    if (missing.length) page.append(warning(missing));
    const results=element('div','','panel-results');
    const rows=[...pending,...entries];
    const empty=tr('No hay cambios pendientes.','No pending changes.');
    if (search) {
      const field=element('label','','desk-search');
      const input=element('input');
      input.type='search';
      input.placeholder=admin?tr('Buscar contenido y horarios','Search content and timetables'):tr('Buscar noticias y borradores','Search news and drafts');
      input.setAttribute('aria-label',input.placeholder);
      field.append(icon('search'),input);
      page.append(field);
      const fold=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const index=rows.map(row=>fold([row.label,row.hint,...searchableText(row.doc)].join(' ')));
      input.oninput=()=>{
        const terms=fold(input.value.trim()).split(/\s+/);
        const hits=rows.filter((_,i)=>terms.every(term=>index[i].includes(term)));
        results.replaceChildren(...hits.map(entry=>link(entry)));
        if (!hits.length) results.append(element('p',tr('Sin coincidencias.','No matches.'),'empty-line'));
      };
      input.oninput();
    } else {
      results.append(...rows.map(entry=>link(entry)));
      if (!rows.length && !missing.length) results.append(element('p',empty,'empty-line'));
      page.append(button(tr('Gestionar borradores de noticias','Manage news drafts'),open('draft')));
    }
    page.append(results);
    return page;
  }
  function home(groups,notebook,snapshot) {
    const {pending,missing}=collect(groups,snapshot);
    const stats=element('div','','totals');
    const labels=names();
    notebook.classList.add('admin-book');
    for (const [key,caption,value] of [
      ['news',labels.news,groups.news.rows.length],['avisos',labels.avisos,board.active.length],
      ['pending',labels.pending,missing.length?'—':pending.length],
      ['calendar',tr('Eventos','Events'),publicPlanner.events.length]]) {
      const entry=button('',open(key),'total');
      entry.dataset.list=key;
      entry.append(element('b',String(value)),element('span',caption));
      stats.append(entry);
    }
    notebook.append(stats);
    const quick=element('div','','panel-quick');
    for (const [key,caption] of [['news',tr('Noticia','Story')],['avisos',tr('Aviso','Notice')],
      ['calendar',tr('Evento','Event')],['exams',tr('Examen','Exam')]]) {
      const add=button('',()=>key==='news'?edit():dashboard(key,null,true),key==='avisos'?'create-notice':'');
      add.dataset.create=key;
      add.append(symbol(key),caption,icon('add'));
      quick.append(add);
    }
    const columns=element('div','','overview-lists panel-columns');
    function block(key,caption,target,rows,empty) {
      const box=element('section');
      box.dataset.block=key;
      box.append(heading(caption,target),...rows.slice(0,3).map(entry=>link(entry)));
      if (key==='draft' && missing.length) box.append(warning(missing));
      else if (!rows.length) box.append(element('p',empty,'empty-line'));
      columns.append(box);
    }
    block('draft',tr('Pendientes','Pending'),'pending',pending,tr('No hay cambios pendientes.','No pending changes.'));
    block('agenda',tr('Próximas fechas','Coming up'),'agenda',upcoming(),tr('No hay próximas fechas.','No upcoming dates.'));
    block('news',tr('Últimas noticias','Latest news'),'news',groups.news.rows.slice(0,3).map(row=>({
      key:'news',label:titleFor(row),hint:dateFor(row),action:()=>preview(row.content,open('home'))
    })),groups.news.empty);
    block('avisos',tr('Avisos vigentes','Active notices'),'avisos',board.active.slice(0,3).map(row=>({
      key:'avisos',label:titleFor(row),hint:localized(row,'body'),action:open('avisos',row.id)
    })),tr('No hay avisos vigentes.','No active notices.'));
    return [notebook,element('h2',tr('Acciones rápidas','Quick actions'),'quick-title'),quick,columns];
  }
  return {hub,agenda,directory,home,load,reset};
}
