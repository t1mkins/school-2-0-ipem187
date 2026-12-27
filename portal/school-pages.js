const networks={instagram:'Instagram',facebook:'Facebook',youtube:'YouTube'};
const profile=(key,value)=>new RegExp('^https://(www[.])?'+key+'[.]com/[a-zA-Z0-9_@./-]+$').test(value);
const email=/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$/;
const phone=value=>/^[+]?[0-9() .-]+$/.test(value) && /^[0-9]{6,15}$/.test(value.replace(/[^0-9]/g,''));

export function schoolPages({element,icon,tool,tr,media,supabase}) {
  const names=()=>({about:tr('Nuestra escuela','Our school'),contact:tr('Contacto','Contact')});
  const lang=()=>tr('es','en');
  const panels={};
  const live={};
  let serial=0,unavailable=false;
  for (const part of Object.keys(names())) {
    const fallback=byId(part).querySelector('.panel');
    const content=element('div');
    fallback.after(content);
    panels[part]={fallback,content};
  }
  function link(text,href) {
    const a=element('a',text);
    a.href=href;
    if (href.startsWith('https://')) {
      a.target='_blank';
      a.rel='noopener noreferrer';
      a.append(icon('external'));
    }
    return a;
  }
  function page(part,doc,language,photos=null,previewMedia=media) {
    const t=(es,en)=>language==='es'?es:en;
    const body=element('div','','school-page school-'+part);
    if (part==='about') {
      const copy=element('div','','school-copy');
      copy.append(element('h2',doc['title_'+language]),element('p',doc['body_'+language]));
      body.append(copy);
      if (photos) previewMedia.preview(body,doc,photos);
      else media.feed(body,doc,false);
      return body;
    }
    function row(key,name,...values) {
      const line=element('div','','school-line');
      const detail=element('div');
      detail.append(element('small',name),...values);
      line.append(icon(key),detail);
      body.append(line);
    }
    if (doc.address) row('pin',t('Dirección','Address'),element('p',doc.address));
    const phones=[doc.phone,doc.phone2].filter(phone);
    if (phones.length) row('phone',t('Teléfono','Phone'),...phones.map(v=>link(v,'tel:'+v.replace(/[^0-9+]/g,''))));
    if (email.test(doc.email)) row('mail',t('Correo electrónico','Email'),link(doc.email,'mailto:'+doc.email));
    const hours=doc['hours_'+language];
    if (hours) row('clock',t('Horario de atención','Office hours'),element('p',hours));
    const socials=Object.entries(networks).filter(([k])=>profile(k,doc[k])).map(([k,name])=>link(name,doc[k]));
    if (socials.length) row('external',t('Redes sociales','Social media'),...socials);
    return body;
  }
  function render() {
    for (const [part,{fallback,content}] of Object.entries(panels)) {
      fallback.hidden=!!live[part];
      content.replaceChildren();
      if (live[part]) content.append(page(part,live[part],lang()));
      else if (unavailable) content.append(tool('reload',tr('No se pudo cargar. Reintentar','Could not load. Retry'),load,'text-link'));
    }
  }
  async function load() {
    const request=++serial;
    const {data,error}=await supabase.rpc('get_school_pages');
    if (request!==serial) return;
    unavailable=!!error && !['PGRST202','42883'].includes(error.code);
    if (!error) Object.assign(live,data);
    render();
  }
  return {names,lang,render,load,page,networks,profile,email,phone,live};
}
