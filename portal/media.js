// One ordered attachment list per story. Only opaque object names reach Postgres.
export function newsMedia({storage,element,icon,tr}) {
  const mb=1024*1024;
  const pathPattern=/^[a-f0-9]{32}\.(jpg|pdf)$/;
  const photo=item=>item.path.endsWith('.jpg');
  const files=list=>Array.isArray(list)?list.slice(0,8)
    .filter(path=>typeof path==='string' && pathPattern.test(path)).map(path=>({path})):[];
  const label=n=>tr('Foto ','Photo ')+(n+1);
  const pdf=n=>tr('Documento ','Document ')+(n+1)+' · PDF';
  function control(text,action,cls) {
    const b=element('button',text,cls);
    b.type='button';
    b.onclick=action;
    return b;
  }
  async function read(item) {
    if (item.blob) return item.blob;
    const {data,error}=await storage.download(item.path);
    if (error || !data) throw new Error('Unavailable');
    return data;
  }
  // Only published, immutable photos use this tab's cache. Never share an
  // editor's blobs, preview downloads or PDFs with the public reader.
  const photos=new Map();
  let bytes=0;
  function discard(key) {
    const entry=photos.get(key);
    if (entry?.url) {
      URL.revokeObjectURL(entry.url);
      bytes-=entry.size;
    }
    photos.delete(key);
  }
  function clearPhotos() {
    for (const key of photos.keys()) discard(key);
  }
  function publicPhoto(item) {
    const key=item.path;
    const hit=photos.get(key);
    if (hit) {
      photos.delete(key);
      photos.set(key,hit);
      return hit;
    }
    const entry={};
    photos.set(key,entry);
    entry.ready=read(item).then(blob=>{
      // A sign-out or feed refresh can invalidate an outstanding request.
      if (photos.get(key)!==entry) throw new Error('Stale photo');
      entry.url=URL.createObjectURL(blob);
      entry.size=blob.size;
      bytes+=entry.size;
      for (const [path,old] of photos) {
        if (bytes<=24*mb && photos.size<=24) break;
        if (old.url && old!==entry) discard(path);
      }
      return entry.url;
    }).catch(error=>{
      if (photos.get(key)===entry) discard(key);
      throw error;
    });
    return entry;
  }
  const canPreload=()=>!navigator.connection?.saveData &&
    !['slow-2g','2g'].includes(navigator.connection?.effectiveType);
  function warm(item) {
    if (item?.published && canPreload() && !photos.has(item.path)) {
      publicPhoto(item).ready.catch(()=>{}); // A visible tile can retry later.
    }
  }

  async function imageIn(target,item,alt) {
    const image=element('img');
    image.alt=alt;
    image.className='photo-pending';
    target.replaceChildren(image);
    const entry=item.published?publicPhoto(item):null;
    let localUrl;
    try {
      if (!entry) localUrl=URL.createObjectURL(await read(item));
      const url=localUrl || entry.url || await entry.ready;
      if (image.parentNode!==target) return;
      image.src=url;
      await image.decode();
      image.classList.remove('photo-pending');
    } catch {
      if (entry && image.isConnected && photos.get(item.path)===entry) discard(item.path);
      if (image.parentNode===target) target.replaceChildren(element('span',tr('Foto no disponible','Photo unavailable')));
    } finally {
      if (localUrl) URL.revokeObjectURL(localUrl);
    }
  }
  async function download(item,n,btn) {
    btn.disabled=true;
    try {
      const blob=await read(item);
      if (await blob.slice(0,5).text()!=='%PDF-') throw new Error();
      const link=element('a');
      const url=URL.createObjectURL(new Blob([blob],{type:'application/octet-stream'}));
      link.href=url;
      link.download='IPEM187-'+(n+1)+'.pdf';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch {
      btn.textContent=tr('Reintentar descarga · PDF','Retry download · PDF');
    } finally {btn.disabled=false}
  }

  function fullScreen(items,start,onOpen) {
    const overlay=element('dialog','','photo-view');
    overlay.setAttribute('aria-label',tr('Galería de fotos','Photo gallery'));
    const frame=element('div','','photo-frame');
    const counter=element('strong');
    counter.setAttribute('aria-live','polite');
    let current=start;
    function move(amount) {
      current=(current+amount+items.length)%items.length;
      counter.textContent=label(current)+tr(' de ',' of ')+items.length;
      imageIn(frame,items[current],label(current));
      if (items.length>1) warm(items[(current+1)%items.length]);
    }
    const close=control('×',()=>overlay.close(),'photo-close');
    close.setAttribute('aria-label',tr('Cerrar','Close'));
    const tools=element('div','','photo-tools');
    tools.append(counter,close);
    const pager=element('div','','photo-pager');
    for(const step of [-1,1]) {
      const b=control('',()=>move(step),'');
      b.append(icon(step<0?'back':'arrow'));
      b.setAttribute('aria-label',step<0?tr('Anterior','Previous'):tr('Siguiente','Next'));
      pager.append(b);
    }
    pager.hidden=items.length<2;
    overlay.onkeydown=e=>{
      if (e.key==='ArrowRight') move(1);
      if (e.key==='ArrowLeft') move(-1);
    };
    let startX;
    frame.ontouchstart=e=>{startX=e.touches.length===1?e.touches[0].clientX:null};
    frame.ontouchend=e=>{
      const shift=e.changedTouches[0].clientX-startX;
      if (startX!=null && Math.abs(shift)>55) move(shift<0?1:-1);
      startX=null;
    };
    overlay.append(tools,frame,pager);
    overlay.onclose=()=>overlay.remove();
    document.body.append(overlay);
    overlay.showModal();
    onOpen?.(overlay,start);
    move(0);
  }

  const loaders=new WeakMap();
  function observePhotos(margin) {
    if (typeof IntersectionObserver!=='function') return null;
    return new IntersectionObserver((entries,observer)=>{
      for (const {target,isIntersecting} of entries) if (isIntersecting || !target.isConnected) {
        observer.unobserve(target);
        if (target.isConnected) loaders.get(target)?.();
        loaders.delete(target);
      }
    },{rootMargin:canPreload()?margin+'px 0px':'0px'});
  }
  const covers=observePhotos(640);
  const thumbnails=observePhotos(120);
  function gallery(parent,items,compact,defer,onOpen) {
    const images=items.filter(photo);
    const docs=items.filter(item=>!photo(item));
    if (images.length) {
      const grid=element('div','','story-photos');
      images.slice(0,compact?1:images.length).forEach((item,i)=>{
        const open=control('',()=>fullScreen(images,i,onOpen),'photo-tile');
        open.setAttribute('aria-label',tr('Ampliar foto ','Enlarge photo ')+(i+1));
        const target=element('span');
        open.append(target);
        if (!i && images.length>1) open.append(element('b',images.length+tr(' fotos',' photos')));
        grid.append(open);
        // A reader is already in the foreground. Start its cover immediately.
        const observer=i===0?covers:thumbnails;
        if (defer && observer && !(onOpen && (i===0 || photos.has(item.path)))) {
          loaders.set(target,()=>imageIn(target,item,label(i)));
          observer.observe(target);
        } else imageIn(target,item,label(i));
      });
      parent.append(grid);
    }
    if (compact || !docs.length) return;
    const links=element('div','','story-documents');
    docs.forEach((item,n)=>{
      const link=control(pdf(n),()=>download(item,n,link),'btn secondary');
      link.prepend(icon('download'));
      links.append(link);
    });
    parent.append(links);
  }

  let preloadCover=false;
  function resetFeed() {
    covers?.disconnect();
    thumbnails?.disconnect();
    preloadCover=(!location.hash || location.hash==='#home') && !document.hidden;
  }
  function feed(parent,content,compact,onOpen) {
    const items=files(content.media);
    for (const item of items) item.published=true;
    if (compact && preloadCover && items.some(photo)) {
      warm(items.find(photo));
      preloadCover=false;
    }
    gallery(parent,items,compact,true,onOpen);
  }
  return {mb,photo,files,control,label,pdf,fullScreen,imageIn,download,feed,clearPhotos,resetFeed,
    preview:(parent,content,local)=>gallery(parent,local || files(content.media),false,false)};
}
