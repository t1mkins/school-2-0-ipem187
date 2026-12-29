// Transport for local Playwright checks. No HTTP listener, project URL or live credentials.
const fixture=require('./editorial.cjs');
const setup=require('../scripts/setup-sql.cjs');
const {readFileSync}=require('node:fs');
const {createInterface}=require('node:readline');

(async()=>{
  const {db,query,login,uid}=await fixture();
  await db.exec(setup());
  await db.exec("insert into school_private.staff values ('"+uid(2)+"','admin')");
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261220000100_planner.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261222000100_contraturno.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261223000100_exams.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261226000100_faq.sql','utf8'));
  await require('./notices.cjs')(db);
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261220000300_school_pages.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261227000100_profiles.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261228000100_settings.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261229000100_academic_options.sql','utf8'));
  await db.exec(readFileSync(__dirname+'/../supabase/migrations/20261229000200_class_shifts.sql','utf8'));
  const input=createInterface({input:process.stdin});
  console.log('ready');
  for await(const line of input) {
    const {path,data,admin}=JSON.parse(line);
    await login(admin?2:0);
    try {
      if (path==='/upload') {
        await query("insert into storage.objects values ('ipem-news',$1,$2,$3)",
          [data.name,uid(2),JSON.stringify({mimetype:data.type})]);
        console.log('{}');
        continue;
      }
      const rows=path.endsWith('/manage_school_settings')
        ? await query('select public.manage_school_settings($1,$2,$3,$4) as plan',[data.action,data.expected??null,data.contact_expected??null,JSON.stringify(data.doc)??null])
        : path.endsWith('/my_school_profile')
        ? await query('select public.my_school_profile($1,$2) as plan',[JSON.stringify(data.doc)??null,data.expected??null])
        : path.endsWith('/school_activity')
        ? await query('select public.school_activity() as plan')
        : path.endsWith('/get_school_pages')
        ? await query('select public.get_school_pages() as plan')
        : path.endsWith('/manage_school_page')
        ? await query('select public.manage_school_page($1,$2,$3,$4) as plan',
          [data.part,data.action,data.expected??null,JSON.stringify(data.doc)??null])
        : path.endsWith('/get_school_notices')
        ? await query('select public.get_school_notices() as plan')
        : path.endsWith('/manage_school_notice')
        ? await query('select public.manage_school_notice($1,$2,$3,$4) as plan',
          [data.action,data.notice_id??null,data.expected??null,JSON.stringify(data.doc)??null])
        : path.endsWith('/get_school_planner')
        ? await query('select public.get_school_planner() as plan')
        : await query('select public.manage_school_plan($1,$2,$3,$4) as plan',
          [data.part,data.action,data.expected??null,JSON.stringify(data.items)??null]);
      console.log(JSON.stringify(rows[0].plan));
    } catch (e) {console.log(JSON.stringify({code:e.code,message:'RPC failed'}))}
  }
  await db.close();
})();
