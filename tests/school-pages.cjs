const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const fixture=require('./editorial.cjs');
const setup=require('../scripts/setup-sql.cjs');
const install=require('./notices.cjs');
const patch=readFileSync(__dirname+'/../supabase/migrations/20261220000300_school_pages.sql','utf8');
async function check(){
  const {db,query,login,uid,denied}=await fixture();
  await db.exec(setup());
  await db.exec("insert into school_private.staff values ('"+uid(2)+"','admin'),('"+uid(1)+"','editor')");
  await install(db);
  await db.exec(patch);
  const rpc=async(part,action='read',revision=null,doc=null)=>(await query(
    'select public.manage_school_page($1,$2,$3,$4) result',[part,action,revision,JSON.stringify(doc)]))[0].result;
  const get=async()=> (await query('select public.get_school_pages() result'))[0].result;
  const files=async()=> (await query('select name from storage.objects')).map(o=>o.name);
  const photo='c'.repeat(32)+'.jpg';
  const about={title_es:'Escuela',title_en:'School',body_es:'Mensaje',body_en:'Text',media:[photo]};
  const contact={address:'Calle de prueba 1',phone:'+54 (351) 555-0100',phone2:'',email:'info@example.org',
    hours_es:'Mañana',hours_en:'Morning',instagram:'https://www.instagram.com/example/',facebook:'',youtube:'https://youtube.com/@example'};
  await login(2);
  await assert.rejects(rpc('about','save',0,about),{code:'23514'});
  await query("insert into storage.objects values ('ipem-news',$1,$2,$3)",[photo,uid(2),'{"mimetype":"image/jpeg"}']);
  await rpc('about','save',0,{...about,body_en:''});
  await rpc('contact','save',0,contact);
  await db.exec('reset role');
  await db.exec(patch);
  for(const n of [0,1,6]){
    await login(n);
    await denied('select * from school_private.school_pages');
    await denied('delete from school_private.school_pages');
    for(const action of ['read','save','publish','discard','withdraw']) {
      await assert.rejects(rpc('about',action,1,about),{code:'42501'});
    }
    assert.deepEqual(await get(),{about:null,contact:null});
    assert.deepEqual(await files(),[]);
  }
  await login(2);
  assert.deepEqual((await rpc('contact')).draft,contact);
  await assert.rejects(rpc('about','publish',0,about),{code:'P0001'});
  await assert.rejects(rpc('about','publish',1,{...about,body_en:''}),{code:'22023'});
  await assert.rejects(rpc('about','save',1,{...about,media:['c'.repeat(32)+'.pdf']}),{code:'23514'});
  for(const change of [{hours_en:''},{email:'a@example.org?x'},{phone:'123'},{youtube:'javascript:bad'},
    {instagram:'https://instagram.com.example.org/name'},{extra:2},{media:[photo]},{facebook:null}]){
    await assert.rejects(rpc('contact','publish',1,{...contact,...change}),{code:'22023'});
  }
  await rpc('contact','publish',1,contact);
  assert.deepEqual(await get(),{about:null,contact});
  await rpc('about','publish',1,about);
  await rpc('contact','save',2,{...contact,phone:''});
  await login(0);
  assert.deepEqual(await get(),{about,contact});
  assert.deepEqual(await files(),[photo]);
  await login(2);
  await rpc('contact','discard',3);
  assert.equal((await rpc('contact')).draft,null);
  await rpc('about','withdraw',2);
  assert.deepEqual((await rpc('about')).draft,about);
  await login(0);
  assert.deepEqual(await files(),[]);
  assert.deepEqual(await get(),{about:null,contact});
  await db.close();
  console.log('PASS school pages, independent publication, roles, validation, private photos, revisions, withdrawal, reinstall');
}
check().catch(e=>{console.error(e);process.exitCode=1});
