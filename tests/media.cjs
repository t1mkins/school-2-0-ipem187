const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const fixture=require('./editorial.cjs');
const setupSQL=require('../scripts/setup-sql.cjs');

async function check() {
  const {db,query,denied,login,uid}=await fixture();
  await db.exec(`
    create schema storage;
    grant usage on schema storage to anon,authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,owner_id text,metadata jsonb,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
  `);
  await db.exec(setupSQL());
  await db.exec(`insert into school_private.staff values ('${uid(1)}','editor'),('${uid(2)}','admin'),('${uid(3)}','editor')`);
  const content={title_es:'Prueba',title_en:'Test',body_es:'Texto',body_en:'Text'};
  const draft = async doc=>(await query("insert into public.submissions(kind,content) values ('news',$1) returning id",[doc]))[0].id;
  const publish=async id=>(await query("select public.publish_news($1) as id",[id]))[0].id;
  await login(1);
  await publish(await draft(content));
  await db.exec('reset role');
  const patch=readFileSync(join(__dirname,'../supabase/migrations/20261218000500_news_media.sql'),'utf8');
  await db.exec(patch);
  await db.exec(patch);
  assert.equal((await query('select public from storage.buckets'))[0].public,false);
  const photo='a'.repeat(32)+'.jpg',file='b'.repeat(32)+'.pdf';
  const upload=(path,owner=1,mime='image/jpeg')=>`insert into storage.objects values('ipem-news','${path}','${uid(owner)}','{"mimetype":"${mime}"}')`;
  const read=async()=> (await query("select name from storage.objects order by name")).map(x=>x.name);
  for (const n of [0,4,5,6]) {
    await login(n);
    await denied(upload(photo,n));
  }
  await login(1);
  await denied(upload('bad.jpg'));
  await denied(upload(photo,2));
  await query(upload(photo));
  await query(upload(file,1,'application/pdf'));
  assert.deepEqual(await read(),[photo,file]);
  for (const media of [[photo,photo],['https://example.org'],[null],[],{},[file,file,file]]) {
    await assert.rejects(draft({...content,media}),{code:'23514'});
  }
  await assert.rejects(draft({...content,media:['f'.repeat(32)+'.jpg']}),{code:'P0001'});
  const id=await draft({...content,media:[photo,file]});
  for (const n of [0,3]) {
    await login(n);
    assert.deepEqual(await read(),[]);
  }
  await assert.rejects(draft({...content,media:[photo]}),{code:'P0001'});
  await login(2);
  assert.deepEqual(await read(),[photo,file]);
  await login(1);
  const article=await publish(id);
  await login(0);
  assert.deepEqual(await read(),[photo,file]);
  assert.equal((await query("select * from public.publications")).length,2);
  await login(2);
  await query('select public.set_news_archived($1,1,true)',[article]);
  await login(0);
  assert.deepEqual(await read(),[]);
  await login(2);
  await query('select public.set_news_archived($1,2,false)',[article]);
  await login(0);
  assert.deepEqual(await read(),[photo,file]);
  await login(2);
  await query('select public.delete_news($1,3)',[article]);
  await login(0);
  assert.deepEqual(await read(),[]);
  await db.close();
  console.log('PASS private Storage policies, legacy news, file ownership, drafts, publishing, archiving and deletion');
}
check().catch(error=>{ console.error(error); process.exitCode=1; });
