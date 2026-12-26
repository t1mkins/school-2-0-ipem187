const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const fixture=require('./editorial.cjs');
const setup=require('../scripts/setup-sql.cjs');
(async()=>{
  const {db,query,uid,login,denied}=await fixture();
  const install=readFileSync(__dirname+'/../supabase/migrations/20261220000100_planner.sql','utf8');
  await db.exec(setup());
  await db.exec("insert into school_private.staff values ('"+uid(1)+"','editor'),('"+uid(2)+"','admin'),('"+uid(5)+"','admin')");
  await db.exec(install);
  const live=async()=> (await query('select public.get_school_planner() as p'))[0].p;
  const act=async(part,action,rev,items)=>(await query('select public.manage_school_plan($1,$2,$3,$4) as p',
    [part,action,rev,JSON.stringify(items)??null]))[0].p;
  const event={id:'a'.repeat(32),title_es:'Acto',title_en:'Ceremony',date:'2028-02-29',time:'10:15',detail_es:'',detail_en:''};
  const lesson={id:'b'.repeat(32),title_es:'Arte',title_en:'Art',group:'1A',day:'0',shift:'M',start:'08:00',end:'09:00',kind:'lesson',teacher:'',room:'11'};
  for (const id of [0,1,5,6]) {
    await login(id);
    assert.deepEqual(await live(),{calendar:null,schedule:null});
    await denied('select * from school_private.planner');
    for (const action of ['read','save','publish','discard']) {
      await assert.rejects(act('calendar',action,0,[event]),{code:'42501'});
      await assert.rejects(act('schedule',action,0,[lesson]),{code:'42501'});
    }
  }
  await login(2);
  await denied("update school_private.planner set published='[]'");
  for(const invalid of [[event,event],[{...event,extra:'x'}],[{...event,title_en:null}],[{...event,time:'24:00'}],null]) {
    await assert.rejects(act('calendar','save',0,invalid),{code:'22023'});
  }
  await assert.rejects(act('calendar','save',0,[{...event,date:'2027-02-29'}]),{code:'22008'});
  const v=await act('calendar','save',0,[event]);
  assert.equal(v.revision,1);
  await assert.rejects(act('calendar','publish',0),{code:'P0001'});
  const next={...lesson,id:'c'.repeat(32),start:'08:59',end:'10:00'};
  await assert.rejects(act('schedule','save',0,[lesson,next]),{code:'23P01'});
  await assert.rejects(act('schedule','save',0,[{...lesson,end:'07:59'}]),{code:'22023'});
  const slots=[lesson,{...next,start:'09:00'}];
  await act('schedule','save',0,slots);
  await login(0);
  assert.deepEqual(await live(),{calendar:null,schedule:null});
  await login(2);
  await act('calendar','publish',1);
  await act('calendar','save',2,[]);
  await act('schedule','publish',1);
  await db.exec('reset role');
  await db.exec(install);
  await login(0);
  assert.deepEqual(await live(),{calendar:[event],schedule:slots});
  await login(2);
  await act('calendar','discard',3);
  assert.equal((await act('calendar','read')).draft,null);
  await act('schedule','save',2,[]);
  await act('schedule','publish',3);
  assert.deepEqual(await live(),{calendar:[event],schedule:[]});
  const upgrade=readFileSync(__dirname+'/../supabase/migrations/20261222000100_contraturno.sql','utf8');
  await act('schedule','save',4,slots);
  await db.exec('reset role');
  await db.exec(upgrade);
  await db.exec(upgrade);
  await login(2);
  assert.deepEqual((await act('schedule','read')).draft,slots);
  assert.deepEqual(await live(),{calendar:[event],schedule:[]});
  const first={...lesson,kind:'contraturno',group:'6A',subgroup:'1',title_es:'Marco Jurídico',title_en:'Legal Framework'};
  const second={...first,subgroup:'2',id:next.id,title_es:'Administración Financiera',title_en:'Financial Management',start:'08:15',end:'08:50'};
  const pe={...lesson,id:'d'.repeat(32),title_es:'Educación Física',title_en:'Physical Education',group:'6A',kind:'pe',start:'15:00',end:'16:00'};
  const save=items=>act('schedule','save',5,items);
  for (const items of [[{...first,group:'4A'}],[{...first,subgroup:'3'}],[{...first,subgroup:1}],
    [Object.fromEntries(Object.entries(first).filter(([k])=>k!=='subgroup'))],[{...pe,subgroup:'1'}],
    [first,{...second,day:'2',subgroup:'1'}],[first,{...second,title_es:first.title_es}],[{...pe,kind:'bad'}]]) {
    await assert.rejects(save(items),{code:'22023'});
  }
  for (const row of [{...first,id:pe.id},{...pe,start:'08:55',end:'09:20'},
    {...lesson,id:pe.id,group:'6A',kind:'break'},{...lesson,id:pe.id,group:'6A'}]) {
    await assert.rejects(save([first,second,row]),{code:'23P01'});
  }
  await save([first]);
  await assert.rejects(act('schedule','publish',6),{code:'P1871'});
  const twin={...second,start:first.start,end:first.end};
  const pair=[first,twin,pe,{...first,id:'e'.repeat(32),day:'1'}, {...second,id:'f'.repeat(32),day:'1'}];
  await act('schedule','save',6,pair);
  for (const actor of [0,1]) {
    await login(actor);
    assert.deepEqual((await live()).schedule,[]);
    for(const action of ['read','publish','save','discard'])
      await assert.rejects(act('schedule',action,7,pair),{code:'42501'});
  }
  await login(2);
  await act('schedule','publish',7);
  await login(0);
  assert.deepEqual(await live(),{calendar:[event],schedule:pair});
  await db.exec('reset role');
  const examSQL=readFileSync(__dirname+'/../supabase/migrations/20261223000100_exams.sql','utf8');
  await db.exec(examSQL);
  const exam={id:'a'.repeat(32),title_es:'Física',title_en:'Physics',date:'2028-02-29',time:'10:15',
    group:'2B',shift:'*',room:'10',teacher:'A'};
  await login(2);
  for (const change of [{group:'0'},{shift:'X'},{date:'2028-02-31'},{time:'25:00'},{title_en:' '},
    {teacher:null},{student:'unexpected'},{title_es:'x'.repeat(121)}])
    await assert.rejects(act('exams','save',0,[{...exam,...change}]),{code:change.date?'22008':'22023'});
  await assert.rejects(act('exams','save',0,[exam,{...exam,id:'c'.repeat(32)}]),{code:'22023'});
  await act('exams','save',0,[exam]);
  for (const actor of [0,1,4,5,6]) {
    await login(actor);
    assert.deepEqual(await live(),{calendar:[event],schedule:pair,exams:null});
    await denied('select * from school_private.planner');
    for (const action of ['read','save','publish','discard']) await assert.rejects(act('exams',action,1,[exam]),{code:'42501'});
  }
  await login(2);
  await assert.rejects(act('exams','publish',0),{code:'P0001'});
  await act('exams','publish',1);
  await act('exams','save',2,[]);
  assert.deepEqual((await live()).exams,[exam]);
  await act('exams','discard',3);
  await db.exec('reset role');
  await db.exec(examSQL);
  await login(0);
  assert.deepEqual(await live(),{calendar:[event],schedule:pair,exams:[exam]});
  console.log('PASS exams, role permissions, visibility, conflict, validation and reinstall');
  const faqSQL=readFileSync(__dirname+'/../supabase/migrations/20261226000100_faq.sql','utf8');
  await db.exec('reset role');
  await db.exec(faqSQL);
  await db.exec("insert into school_private.staff values ('"+uid(3)+"','admin')");
  await login(2);
  const initial=await act('faq','read');
  assert.equal(initial.draft.length,6);
  assert.equal(initial.published,null);
  const question=initial.draft[0];
  for (const change of [{category:'other'},{id:'bad'},{title_en:' '},{detail_es:null},{detail_en:'x'.repeat(1501)},{extra:'field'}])
    await assert.rejects(act('faq','save',0,[{...question,...change}]),{code:'22023'});
  await assert.rejects(act('faq','save',0,[question,{...question,id:'f'.repeat(32)}]),{code:'22023'});
  await act('faq','save',0,[question]);
  for (const actor of [0,1,5,6]) {
    await login(actor);
    assert.equal((await live()).faq,null);
    await denied('select * from school_private.planner');
    for (const action of ['read','save','publish','discard']) await assert.rejects(act('faq',action,1,[question]),{code:'42501'});
  }
  await login(3);
  await assert.rejects(act('faq','publish',0),{code:'P0001'});
  await act('faq','publish',1);
  await act('faq','save',2,[]);
  await db.exec('reset role');
  await db.exec(faqSQL);
  await login(0);
  assert.deepEqual(await live(),{calendar:[event],schedule:pair,exams:[exam],faq:[question]});
  await login(2);
  assert.deepEqual((await act('faq','read')).draft,[]);
  await act('faq','publish',3);
  assert.deepEqual((await live()).faq,[]);
  await assert.rejects(act('exams','save',4,[{...exam,group:'7'}]),{code:'22023'});
  await act('exams','save',4,[exam]);
  console.log('PASS FAQ draft, permissions, validation, stale revision, publication, removal and reinstall');
  await db.close();
  console.log('PASS paired Contraturno, PE, same times, contained overlaps, legacy snapshots, admin role and drafts');
  console.log('PASS planner access, approval, stale writes, validation, overlap, discard and reinstall');
})().catch(e=>{console.error(e);process.exitCode=1});
