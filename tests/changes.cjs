const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const fixture=require('./editorial.cjs');
const setup=require('../scripts/setup-sql.cjs');
(async()=>{
  const {db,query,uid,login,denied}=await fixture();
  const sql=file=>readFileSync(__dirname+'/../supabase/migrations/'+file+'.sql','utf8');
  const install=sql('20261221000100_timetable_changes');
  await db.exec(setup());
  await db.exec("insert into school_private.staff values ('"+uid(1)+"','editor'),('"+uid(2)+"','admin')");
  await db.exec(sql('20261220000100_planner'));
  const act=async(part,action,rev,items)=>(await query('select public.manage_school_plan($1,$2,$3,$4) as p',
    [part,action,rev,JSON.stringify(items)??null]))[0].p;
  const live=async()=> (await query('select public.get_school_planner() as p'))[0].p;
  const info={title_es:'Arte',title_en:'Art',room:'11',teacher:'A',start:'08:00',end:'09:00'};
  const lesson={...info,id:'a'.repeat(32),kind:'lesson',day:'0',group:'1A',shift:'M'};
  const pause={...lesson,id:'b'.repeat(32),kind:'break',start:'09:00',end:'09:15'};
  const other={...lesson,id:'c'.repeat(32),start:'09:15',end:'10:00'};
  const base=[lesson,pause,other];
  await login(2);
  await act('schedule','save',0,base);
  await act('schedule','publish',1);
  await act('schedule','save',2,[lesson]);
  await db.exec('reset role');
  await db.exec(install);
  const cancel={...info,id:'d'.repeat(32),lesson:lesson.id,action:'cancel',date:'2099-01-05',target:'2099-01-05'};
  const move={...cancel,action:'move',target:'2099-01-06'};
  const sub={...cancel,action:'replace',teacher:'B'};
  for(const role of [0,1,6]){
    await login(role);
    await denied('select changes_draft from school_private.planner');
    for (const op of ['read','save','publish','discard']) await assert.rejects(act('changes',op,3,[cancel]),{code:'42501'});
  }
  await login(2);
  assert.deepEqual((await act('schedule','read')).draft,[lesson]);
  for(const bad of [[sub,cancel],[{...cancel,lesson:pause.id}],[{...move,target:'2099-01-10'}],[{...cancel,date:'2099-01-06'}],
    [{...sub,teacher:'A'}],[{...move,end:'03:00'}],[{...cancel,title_es:null}],[{...move,target:'bad'}]]){
    await assert.rejects(act('changes','save',3,bad),{code:'22023'});
  }
  await assert.rejects(act('changes','save',3,[{...move,target:move.date,start:'08:45',end:'09:10'}]),{code:'23P01'});
  await assert.rejects(act('changes','save',3,[move,{...move,id:'e'.repeat(32),lesson:other.id}]),{code:'23P01'});
  await act('changes','save',3,[move]);
  await login(0);
  assert.deepEqual(await live(),{schedule:base,changes:[],calendar:null});
  await login(2);
  await assert.rejects(act('changes','publish',3),{code:'P0001'});
  await act('changes','publish',4);
  await act('changes','save',5,[sub]);
  assert.deepEqual((await live()).changes,[move]);
  await act('changes','discard',6);
  await act('schedule','save',7,[other]);
  await assert.rejects(act('schedule','publish',8),{code:'23503'});
  await act('schedule','save',8,[...base,{...lesson,id:'f'.repeat(32),day:'1'}]);
  await assert.rejects(act('schedule','publish',9),{code:'23P01'});
  await db.exec('reset role');
  await db.exec(install);
  await login(0);
  assert.deepEqual(await live(),{schedule:base,changes:[move],calendar:null});
  await login(2);
  await act('changes','save',9,[]);
  await act('changes','publish',10);
  await act('schedule','publish',11);
  assert.deepEqual((await live()).changes,[]);
  await db.close();
  console.log('PASS permissions, weekly isolation, publish/withdraw, stale writes, validation, collisions and reinstall');
})().catch(e=>{console.error(e.message,e.where,e.stack.slice(0,580));process.exitCode=1});
