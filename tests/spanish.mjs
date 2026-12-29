// The portal still writes complete records to the existing Supabase schema.
import assert from 'node:assert/strict';
import {pairedText, searchableText} from '../portal/spanish.js';

for (const key of ['title', 'body', 'detail', 'hours']) {
  const es=key+'_es', en=key+'_en';
  const old=Object.freeze({[es]:'Anterior', [en]:'Previous text'});
  const edit=pairedText({[es]:'Texto nuevo'},old,key);
  assert.deepEqual(edit,{[es]:'Texto nuevo', [en]:old[en]});
  assert.deepEqual(searchableText(edit),['Texto nuevo']);
  for (const prior of [null, {[en]:''}]) {
    const added=pairedText({[es]:'Solo en español'},prior,key);
    assert.equal(added[en],added[es]);
  }
  // SQL requires both optional values to be present or both to be empty.
  const empty=pairedText({[es]:''},old,key);
  assert.equal(empty[en],['detail','hours'].includes(key)?'':old[en]);
}
console.log('PASS Spanish forms, retained translations, optional pairs and search');
