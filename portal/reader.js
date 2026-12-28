import {placeholder} from './loading.js';
import {visible,waiting,siteName} from './site.js';
// Reuse the public feed. A URL can only select a row already visible to guests.
export function storyReader({element,icon,tr,media,titleFor,localized,dateFor,stories,status,retry}) {
  const reader=element('dialog','','story-reader');
  reader.setAttribute('aria-labelledby','reader-title');
  document.body.append(reader);
  const siteTitle=document.title;
  let origin=null;
  let photo=null;
  let route='';

  function control(text,action,cls) {
    const node=element('button',text,cls);
    node.type='button';
    node.onclick=action;
    return node;
  }
  function leave() {
    if (history.state?.storyOrigin) return history.back();
    // A shared link can be the first page in the tab. Keep Back inside the portal.
    try {
      history.replaceState(null,'','#news');
      window.dispatchEvent(new Event('hashchange'));
    } catch { location.hash='news'; }
  }
  reader.oncancel=e=>{e.preventDefault(); leave()};

  // Keep a zoomed photo above the article. The URL still points to the story.
  function trackPhoto(overlay,index) {
    photo=overlay;
    if (history.state?.photoIndex==null) {
      try { history.pushState({...history.state,photoIndex:index},''); } catch { /* Local viewer */ }
    }
    overlay.addEventListener('close',()=>{
      if (photo!==overlay) return;
      photo=null;
      if (history.state?.photoIndex!=null) history.back();
    },{once:true});
  }
  window.addEventListener('popstate',()=>{
    if (!reader.open) return;
    const index=history.state?.photoIndex;
    if (photo && index==null) photo.close();
    else if (!photo && index!=null) reader.querySelectorAll('.photo-tile')[index]?.click();
  });

  function render() {
    const current=stories().find(row=>'#story-'+row.id===route);
    const fromHome=origin?.page==='home';
    const backText=fromHome?tr('Inicio','Home'):tr('Noticias','News');
    const bar=element('div','','reader-bar');
    const back=control(backText,leave,'text-link reader-back');
    back.prepend(icon('back'));
    const brand=element('strong',siteName());
    const crest=element('span','','crest');
    crest.setAttribute('aria-hidden','true');
    brand.prepend(crest);
    const toggle=document.querySelector('#langBtn');
    const language=control(tr('EN','ES'),()=>toggle.click(),'lang');
    language.setAttribute('aria-label',toggle.getAttribute('aria-label'));
    bar.append(back,brand,language);
    const page=element('article','','reader-page');
    const heading=element('h1');
    heading.id='reader-title';
    if (current) {
      const date=element('time',dateFor(current,'long'));
      date.dateTime=current.published_at;
      date.prepend(icon('calendar'));
      heading.textContent=titleFor(current);
      page.append(element('span','','bookmark'),date,heading);
      if (current.byline) page.append(element('div',tr('Por ','By ')+current.byline,'story-credit'));
      media.feed(page,current.content,false,trackPhoto);
      page.insertBefore(element('p',localized(current,'body')),page.querySelector('.story-documents'));
    } else {
      const failed=status()==='error';
      heading.textContent=status()==='loading'?tr('Cargando noticia…','Loading story…')
        :failed?tr('No se pudo cargar la noticia','Could not load this story')
        :tr('Esta noticia ya no está disponible','This story is no longer available');
      page.append(heading);
      if (status()==='loading') page.append(placeholder(heading.textContent,'story'));
      if (failed) page.append(control(tr('Reintentar','Retry'),retry,'btn secondary'));
    }
    const end=control(fromHome?tr('Volver al inicio','Back to home'):tr('Volver a noticias','Back to news'),leave,'text-link');
    end.prepend(icon('back'));
    page.append(end);
    document.title=heading.textContent+' · '+siteName();
    const switching=reader.contains(document.activeElement) && document.activeElement.classList.contains('lang');
    reader.replaceChildren(bar,page);
    if (!reader.open) reader.showModal();
    (switching?language:back).focus({preventScroll:true});
    if (!switching) reader.scrollTop=0;
  }

  function sync() {
    if (!waiting() && visible('news') && location.hash.startsWith('#story-')) {
      route=location.hash;
      origin=history.state?.storyOrigin;
      render();
    } else if (reader.open) {
      photo?.close();
      reader.close();
      reader.replaceChildren();
      document.title=siteName()==='IPEM 187'?siteTitle:'School 2.0 | '+siteName();
      // The planner router focuses the section on hashchange. Restore the exact card.
      if (origin && location.hash===origin.hash) {
        const links=document.getElementById(origin.page).querySelectorAll('.feed .read');
        Array.from(links).find(link=>link.hash===route)?.focus({preventScroll:true});
        window.scrollTo(0,origin.y);
      }
    }
  }
  window.addEventListener('hashchange',sync);

  function linkFor(row,compact) {
    const label=tr('Leer noticia','Read story');
    const link=element('a',label,'read');
    link.href='#story-'+row.id;
    link.append(icon('arrow'));
    link.setAttribute('aria-label',label+' · '+titleFor(row));
    link.setAttribute('aria-haspopup','dialog');
    link.onclick=e=>{
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const storyOrigin={page:compact?'home':'news',hash:location.hash,y:window.scrollY};
      try { history.pushState({storyOrigin},'',link.hash); } catch { return; }
      e.preventDefault();
      sync();
    };
    return link;
  }
  return {linkFor,sync};
}
