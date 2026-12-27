import {newsMedia} from './media.js';
export function mediaEditor({supabase,element,icon,tr,run,changed}) {
  const storage=supabase.storage.from('ipem-news');
  const media=newsMedia({storage,element,icon,tr});
  const {mb,photo,files,control,label,pdf,fullScreen,imageIn,download}=media;
  const randomName=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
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
  function editor(form,existing,{photosOnly=false}={}) {
    const items=files(existing);
    const block=element('div','','media-edit');
    const actions=element('div','','file-actions');
    const list=element('div','','file-list');
    const note=element('p','','file-status');
    note.setAttribute('role','status');
    const limits=element('small',photosOnly?tr(
      'Hasta 6 fotos autorizadas de la escuela. La primera será la portada. Evitá datos personales de estudiantes.',
      'Up to 6 approved school photos. The first is the cover. Avoid student personal data.'):tr(
      'Hasta 6 fotos y 2 PDF de 5 MB cada uno. La primera foto será la portada. Evitá datos personales de estudiantes.',
      'Up to 6 photos and 2 PDFs of 5 MB each. The first photo is the cover. Avoid student personal data.'));
    block.append(element('h3',photosOnly?tr('Fotos de la escuela','School photos'):tr('Fotos y documentos','Photos and documents')),limits,actions,list,note);
    form.append(block);
    function markChanged() {
      changed();
      form.dispatchEvent(new Event('mediachange'));
    }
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
            markChanged();
            draw();
          },'text-link'));
        }
        const remove=control('×',()=>{
          items.splice(items.indexOf(item),1);
          markChanged();
          note.textContent='';
          draw();
        },'file-remove');
        remove.setAttribute('aria-label',tr('Quitar ','Remove ')+name);
        row.append(remove);
        list.append(row);
      }
    }
    for(const isPhoto of photosOnly?[true]:[true,false]) {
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
            note.textContent=photosOnly?tr('El máximo es 6 fotos.','The limit is 6 photos.'):
              tr('El máximo es 6 fotos y 2 PDF.','The limit is 6 photos and 2 PDFs.');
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
          markChanged();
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
  return {...media,editor};
}
