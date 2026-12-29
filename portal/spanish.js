// SQL still expects paired strings. Preserve translations when updating a record,
// and use Spanish for a new pair. An optional pair is cleared together.
export function pairedText(doc,previous,...fields){
  for(const field of fields){
    const es=doc[field+'_es'];
    const key=field+'_en';
    doc[key]=previous?.[key]?.trim()?previous[key]:es;
    if(!es && (field==='detail'||field==='hours'))doc[key]='';
  }
  return doc;
}

// Do not match archived translations that the user cannot see or edit.
export function searchableText(doc){
  return Object.entries(doc||{})
    .filter(([key,value])=>!key.endsWith('_en') && typeof value==='string')
    .map(([,value])=>value);
}
