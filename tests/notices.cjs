const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const fixture=require('./editorial.cjs');
const setup=require('../scripts/setup-sql.cjs');
const patch=readFileSync(__dirname+'/../supabase/migrations/20261220000200_notices.sql','utf8');
async function install(db) {
  await db.exec(`
    create schema storage;
    grant usage on schema storage to anon,authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,owner_id text,metadata jsonb,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
  `);
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261218000500_news_media.sql','utf8'));
  await db.exec(patch);
}
module.exports=install;
async function check() {
  const {db,query,login,uid,denied}=await fixture();
  await db.exec(setup());
  await db.exec("insert into school_private.staff values ('"+uid(2)+"','admin'),('"+uid(1)+"','editor')");
  await install(db);
  const rpc=async(action,row,doc)=>(await query('select public.manage_school_notice($1,$2,$3,$4) value',
    [action,row?.id??null,row?.revision??null,JSON.stringify(doc)??null]))[0].value;
  const read=async()=> (await rpc('read')).items[0];
  const feed=async()=> (await query('select public.get_school_notices() value'))[0].value;
  const files=async()=> (await query("select name from storage.objects order by name")).map(o=>o.name);
  const {today,seconds}=await feed();
  assert.ok(seconds>0 && seconds<=86400);
  const media=['a'.repeat(32)+'.jpg','b'.repeat(32)+'.pdf'];
  const doc={title_es:'Aviso',body_es:'Texto',title_en:'Notice',body_en:'Text',audience:'1A',priority:'urgent',starts:today,ends:today,pinned:false,media};
  await login(2);
  for(const name of media) await query("insert into storage.objects values ('ipem-news',$1,$2,$3)",
    [name,uid(2),JSON.stringify({mimetype:name.endsWith('jpg')?'image/jpeg':'application/pdf'})]);
  for (const invalid of [{priority:'x'},{pinned:1},{audience:'7C'},{starts:'2030-02-31'},{ends:'2000-01-01'},
    {body_en:''},{title_es:null},{media:['a'.repeat(32)+'.pdf']},{extra:1}]) {
    await assert.rejects(rpc('publish',null,{...doc,...invalid}),e=>['22023','22008','23514'].includes(e.code));
  }
  await rpc('save',null,doc);
  const draft=await read();
  await db.exec('reset role');
  await db.exec(patch);
  for(const user of [0,1,6]) {
    await login(user);
    await denied('select * from school_private.notices');
    await denied('delete from school_private.notices');
    for(const action of ['read','save','publish','withdraw','delete']) await assert.rejects(rpc(action,draft,doc),{code:'42501'});
    assert.deepEqual((await feed()).items,[]);
    assert.deepEqual(await files(),[]);
  }
  await login(2);
  await rpc('publish',draft,{...doc,starts:'2099-01-01',ends:''});
  await login(0);
  assert.deepEqual((await feed()).items,[]);
  assert.deepEqual(await files(),[]);
  await login(2);
  await assert.rejects(rpc('publish',draft,doc),{code:'P0001'});
  await rpc('publish',await read(),doc);
  await rpc('save',await read(),{...doc,title_en:'Private'});
  await login(0);
  assert.deepEqual((await feed()).items,[{id:draft.id,content:doc}]);
  assert.deepEqual(await files(),media);
  await login(2);
  await rpc('discard',await read());
  assert.equal((await read()).draft,null);
  await db.exec(`reset role; update school_private.notices set published=published||'{"starts":"2000-01-01","ends":"2000-01-02"}'::jsonb`);
  await login(0);
  assert.deepEqual((await feed()).items,[]);
  assert.deepEqual(await files(),[]);
  await login(2);
  await rpc('publish',await read(),doc);
  await rpc('withdraw',await read());
  assert.deepEqual((await read()).draft,doc);
  assert.deepEqual((await feed()).items,[]);
  await rpc('delete',await read());
  assert.equal(await read(),undefined);
  await db.close();
  console.log('PASS notices, rights, validation, revisions, inclusive dates, scheduling, expiry, private files and reinstallation');
}
if(require.main===module) check().catch(e=>{console.error(e);process.exitCode=1});
