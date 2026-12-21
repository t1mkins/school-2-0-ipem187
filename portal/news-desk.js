// A draft can be partial. The server still validates both languages on publication.
export function missingLanguages(content) {
  return ['es','en'].filter(code=>['title','body'].some(part=>!String(content[part+'_'+code]??'').trim()));
}

export function newsDesk({element,icon,button,tr,titleFor,edit,dashboard}) {
  function progress(content) {
    const missing=missingLanguages(content);
    if (!missing.length) return tr('Listo para publicar','Ready to publish');
    if (missing.length===2) return tr('Completar ambos idiomas','Complete both languages');
    return missing[0]==='es'?tr('Completar español','Complete Spanish'):tr('Completar inglés','Complete English');
  }
  const complete=row=>!missingLanguages(row.content).length;
  const matches=(row,filter)=>filter==='all' || complete(row)===(filter==='ready');
  function filters(rows,initial,onChange) {
    const tabs=element('div','','draft-filters');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label',tr('Estado del borrador','Draft status'));
    for (const [key,label] of [['all',tr('Todos','All')],['writing',tr('En curso','In progress')],['ready',tr('Listos','Ready')]]) {
      const count=rows.filter(row=>matches(row,key)).length;
      const tab=button('',()=>{
        for (const item of tabs.children) item.setAttribute('aria-pressed',String(item===tab));
        onChange(key);
      },'draft-filter');
      tab.dataset.filter=key;
      tab.setAttribute('aria-pressed',String(initial===key));
      tab.append(label,element('span',String(count)));
      tabs.append(tab);
    }
    return tabs;
  }
  function status(content) {
    const ready=!missingLanguages(content).length;
    const note=element('span','','draft-status');
    note.dataset.ready=String(ready);
    note.append(icon(ready?'check':'edit'),progress(content));
    return note;
  }
  function queue(rows,current,select) {
    const block=element('section','','draft-queue');
    const head=element('div','','list-heading');
    head.append(element('h2',tr('Mis borradores','My drafts')));
    block.append(head);
    if (!rows.length) {
      block.append(element('p',tr('Cuando guardes una noticia, vas a poder seguir escribiendo acá.',
        'Save a story as a draft to continue writing here.'),'empty-line'));
      return block;
    }
    const more=button(tr('Ver todos','View all'),()=>dashboard('draft'));
    more.append(icon('arrow'));
    head.append(more);
    const list=element('div','','draft-stack');
    function draw(key) {
      const subset=rows.filter(row=>matches(row,key));
      list.replaceChildren();
      for (const row of subset.slice(0,3)) {
        const link=button('',()=>edit(row),'jump');
        const copy=element('span');
        const mark=element('span','','stamp');
        mark.append(icon('draft'));
        copy.append(element('span',titleFor(row),'jump-title'),status(row.content));
        link.append(mark,copy,icon('arrow'));
        list.append(link);
      }
      if (!subset.length) list.append(element('p',tr('No hay borradores en este estado.',
        'No drafts with this status.'),'empty-line'));
    }
    block.append(filters(rows,current,key=>{select(key);draw(key)}),list);
    draw(current);
    return block;
  }
  return {status,filters,matches,progress,queue};
}
