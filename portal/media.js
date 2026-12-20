// One ordered attachment list per story. Only opaque object names reach Postgres.
export function newsMedia({supabase,element,icon,tr,run,changed}) {
  const storage=supabase.storage.from('ipem-news');
  const mb=1024*1024;
  const pathPattern=/^[a-f0-9]{32}\.(jpg|pdf)$/;
  const photo=item=>item.path.endsWith('.jpg');
  const files=list=>Array.isArray(list)?list.slice(0,8)
    .filter(path=>typeof path==='string' && pathPattern.test(path)).map(path=>({path})):[];
  const randomName=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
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
  // Decode and re-encode camera images locally. This drops EXIF and GPS tags.
  async function compress(file) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>20*mb) throw new Error();
    const url=URL.createObjectURL(file);
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82));
      if (!blob || blob.size>5*mb) throw new Error();
      return blob;
    } finally {URL.revokeObjectURL(url)}
  }
  async function imageIn(target,item,alt) {
    const image=element('img');
    image.alt=alt;
    target.replaceChildren(image);
    try {
      const blob=await read(item);
      if (image.parentNode!==target) return;
      const url=URL.createObjectURL(blob);
      try {
        image.src=url;
        await image.decode();
      } finally {URL.revokeObjectURL(url)}
    } catch {
      if (image.parentNode===target) target.replaceChildren(element('span',tr('Foto no disponible','Photo unavailable')));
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
  const lazy=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) if (isIntersecting || !target.isConnected) {
      lazy.unobserve(target);
      if (target.isConnected) loaders.get(target)?.();
      loaders.delete(target);
    }
  },{rootMargin:'220px'}):null;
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
        if (defer && lazy) {
          loaders.set(target,()=>imageIn(target,item,label(i)));
          lazy.observe(target);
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

  function editor(form,existing) {
    const items=files(existing);
    const block=element('div','','media-edit');
    const actions=element('div','','file-actions');
    const list=element('div','','file-list');
    const note=element('p','','file-status');
    note.setAttribute('role','status');
    const limits=element('small',tr(
      'Hasta 6 fotos y 2 PDF de 5 MB cada uno. La primera foto será la portada. Evitá datos personales de estudiantes.',
      'Up to 6 photos and 2 PDFs of 5 MB each. The first photo is the cover. Avoid student personal data.'));
    block.append(element('h3',tr('Fotos y documentos','Photos and documents')),limits,actions,list,note);
    form.append(block);
    function draw() {
      list.replaceChildren();
      let photos=0,docs=0;
      for(const item of items) {
        const row=element('div','','file-row');
        const isPhoto=photo(item);
        const index=isPhoto?photos++:docs++;
        const name=isPhoto?(index?label(index):tr('Portada','Cover')):pdf(index);
        const open=control(' ',()=>isPhoto?fullScreen(items.filter(photo),index):download(item,index,open),'file-open');
        open.setAttribute('aria-label',name);
        const thumb=element('span');
        if (isPhoto) imageIn(thumb,item,name);
        else thumb.append(icon('download'));
        open.replaceChildren(thumb,element('b',name));
        row.append(open);
        if (isPhoto && index) {
          row.append(control(tr('Hacer portada','Set cover'),()=>{
            items.splice(items.indexOf(item),1);
            items.unshift(item);
            changed();
            draw();
          },'text-link'));
        }
        const remove=control('×',()=>{
          items.splice(items.indexOf(item),1);
          changed();
          note.textContent='';
          draw();
        },'file-remove');
        remove.setAttribute('aria-label',tr('Quitar ','Remove ')+name);
        row.append(remove);
        list.append(row);
      }
    }
    for(const isPhoto of [true,false]) {
      const pick=element('label','', 'pick-file');
      const input=element('input');
      input.type='file';
      input.multiple=true;
      input.accept=isPhoto?'image/jpeg,image/png,image/webp':'application/pdf,.pdf';
      pick.append(icon(isPhoto?'picture':'draft'),isPhoto?tr('Agregar fotos','Add photos'):tr('Adjuntar PDF','Attach PDF'),input);
      actions.append(pick);
      input.onchange=()=>{
        const selected=Array.from(input.files);
        input.value='';
        if (!selected.length) return;
        run(async()=>{
          if (selected.length+items.filter(i=>photo(i)===isPhoto).length>(isPhoto?6:2)) {
            note.textContent=tr('El máximo es 6 fotos y 2 PDF.','The limit is 6 photos and 2 PDFs.');
            return;
          }
          note.textContent=tr('Preparando archivos…','Preparing files…');
          const additions=[];
          try {
            for (const file of selected) {
              if (!isPhoto && (file.size>5*mb || await file.slice(0,5).text()!=='%PDF-')) throw new Error();
              const blob=isPhoto?await compress(file):new Blob([file],{type:'application/pdf'});
              additions.push({path:randomName()+(isPhoto?'.jpg':'.pdf'),blob});
            }
          } catch {
            note.textContent=isPhoto?tr('Elegí JPG, PNG o WebP de hasta 20 MB.','Choose a JPG, PNG or WebP up to 20 MB.'):
              tr('Elegí un PDF válido de hasta 5 MB.','Choose a valid PDF up to 5 MB.');
            return;
          }
          items.push(...additions);
          changed();
          note.textContent=tr('Listo para guardar.','Ready to save.');
          draw();
        });
      };
    }
    draw();
    return {
      items,
      async save(content) {
        if (!items.length) return;
        for (const item of items) {
          if (!item.blob || item.stored) continue;
          note.textContent=tr('Subiendo archivos…','Uploading files…');
          const {error}=await storage.upload(item.path,item.blob,{cacheControl:'0',upsert:false,contentType:item.blob.type});
          if (error) {
            note.textContent=tr('No se pudo subir el archivo.','File upload failed.');
            throw {code:'media'};
          }
          item.stored=true;
        }
        note.textContent='';
        content.media=items.map(item=>item.path);
      }
    };
  }
  return {editor,resetFeed:()=>lazy?.disconnect(),
    display:(parent,content,compact=false,local=null,defer=false,onOpen)=>gallery(parent,local || files(content.media),compact,defer,onOpen)};
}
