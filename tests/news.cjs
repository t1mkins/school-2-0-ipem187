const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const fixture = require('./editorial.cjs');
const setupSQL = require('../scripts/setup-sql.cjs');

async function check() {
  const { db, query, denied, login, uid } = await fixture();
  await db.exec(setupSQL());
  const bootstrap = readFileSync(join(__dirname,'../supabase/first-admin.sql'),'utf8');
  const appoint = n => db.exec(bootstrap.replace(":= '00000000-0000-0000-0000-000000000000'", ":= '"+uid(n)+"'"));
  await assert.rejects(db.exec(bootstrap), /Check the invited user/);
  await assert.rejects(appoint(4), /Check the invited user/);
  await appoint(2);
  await assert.rejects(appoint(1), /already exists/);
  const invite = (n, role) => `select public.set_staff_role('${uid(n)}',${role ? "'"+role+"'" : 'null'})`;
  const role = async () => (await query('select public.my_staff_role() as role'))[0].role;
  const content = { title_es:'Ejemplo', body_es:'Texto', title_en:'Example', body_en:'Text' };
  const start = `insert into public.submissions(kind,content)
    values ('news','${JSON.stringify(content)}') returning id`;
  const schedule = `insert into public.submissions(kind,content) values ('schedule','{"day":1}') returning id`;
  const publish = id => `select public.publish_news('${id}') as id`;
  const feed = () => query('select id,content,version from public.publications');
  const rows = () => query('select id from public.submissions');
  const create = async sql => (await query(sql))[0].id;

  await login(2);
  assert.equal(await role(),'admin');
  await denied(invite(2,null));
  await assert.rejects(query(invite(4,'editor')), {code:'22023'}); // no invitation
  await assert.rejects(query(invite(3,'owner')), {code:'22023'});
  for (const n of [1,3,5]) await query(invite(n,'editor'));

  const directory = 'select * from public.list_staff_accounts()';
  const change = (n, expected, next, email='user'+n+'@example.org') =>
    query('select public.change_staff_role($1,$2,$3,$4)',[uid(n),email,expected,next]);
  const accounts = await query(directory);
  assert.deepEqual(accounts.map(a=>a.account_id), [2,1,3,5,6].map(uid));
  assert.deepEqual(accounts[0], {account_id:uid(2),email:'user2@example.org',assigned_role:'admin',confirmed:true,is_self:true});
  assert.equal(accounts[3].confirmed,false);
  assert.equal(accounts[4].assigned_role,null);
  // The patch can be run again on an existing school without changing roles.
  await db.exec('reset role');
  await db.exec(readFileSync(join(__dirname,'../supabase/migrations/20261218000400_staff_roles.sql'),'utf8'));
  await login(2);
  assert.deepEqual(await query(directory),accounts);
  await denied('select * from auth.users');
  await denied('select * from school_private.staff');
  for (const next of ['editor',null]) await assert.rejects(change(2,'admin',next),{code:'42501'});
  await assert.rejects(change(4,null,'admin'),{code:'22023'});
  await assert.rejects(change(6,null,'owner'),{code:'22023'});
  await assert.rejects(change(6,null,'admin','other@example.org'),{code:'P0001'});
  await change(6,null,'editor');
  await assert.rejects(change(6,null,'admin'),{code:'P0001'});
  await change(6,'editor','admin');
  await login(6);
  assert.equal(await role(),'admin');
  assert.equal((await query(directory)).length,5);
  await login(2);
  await change(6,'admin','editor');
  await login(6);
  assert.equal(await role(),'editor');
  await denied(directory);
  await login(2);
  await change(6,'editor',null);
  assert.deepEqual(await query(directory),accounts);
  for (const n of [0,1,4,5,6]) {
    await login(n);
    await denied(directory);
    await assert.rejects(change(3,'editor','admin'),{code:'42501'});
  }
  console.log('PASS private staff directory, self protection, stale changes, promotions, demotion and revocation');
  for (const n of [0,4,5,6]) { // visitor, no invite, unconfirmed, no assigned role
    await login(n);
    await denied(start);
    await denied(publish(uid(1)));
    await denied(invite(6,'admin'));
    if (n) assert.equal(await role(),null);
    else await denied('select * from public.submissions');
  }

  await login(1);
  assert.equal(await role(),'editor');
  const draft = await create(start);
  await denied(schedule);
  await denied(invite(1,'admin'));
  await denied("update school_private.staff set role='admin'");
  await denied("update public.submissions set state='pending'");
  await denied("update public.submissions set state='approved'");
  await denied("insert into public.publications(kind,content) values ('news','{}')");
  await denied(`update public.submissions set author_id='${uid(2)}'`);
  await login(3);
  assert.deepEqual(await rows(),[]);
  await denied(publish(draft));
  await login(0);
  assert.deepEqual(await feed(),[]);

  await login(1);
  const save = doc => query('update public.submissions set content=$1 where id=$2 returning id',[doc,draft]);
  for (const doc of [{title_es:'Borrador'}, {...content, body_es:' \t '}, {...content, body_en:12},
      {...content, title_en:'a'.repeat(181)}, {...content, author_id:'private'}]) {
    await save(doc);
    await assert.rejects(query(publish(draft)), {code:'23514'});
    assert.deepEqual(await feed(),[]);
  }
  await save(content);
  const news = await create(publish(draft));
  await denied(publish(draft));
  assert.deepEqual(await save(content),[]);
  const revision = `insert into public.submissions(kind,content,publication_id,base_version)
    select kind,content || '{"title_es":"Nuevo"}'::jsonb,id,version from public.publications
    where id='${news}' returning id`;
  const archive = (version, flag) => `select public.set_news_archived('${news}',${version},${flag})`;
  await denied(revision);
  await denied(archive(1,true));
  await denied('delete from public.publications');
  await denied('update public.publications set content=content');
  await login(0);
  assert.deepEqual(await feed(),[{id:news,content,version:1}]);

  await login(2);
  const first = await create(revision);
  const stale = await create(revision);
  assert.equal(await create(publish(first)),news);
  await assert.rejects(query(publish(stale)), /Stale news revision/);
  assert.equal((await feed())[0].content.title_es,'Nuevo');
  await query(archive(2,true));
  assert.equal((await feed()).length,1);
  for (const n of [0,1,6]) {
    await login(n);
    assert.deepEqual(await feed(),[]);
  }
  await login(2);
  await query(archive(3,false));
  const ownNews = await create(start);
  await query(publish(ownNews));
  const original = await create(schedule);
  await denied(publish(original));
  await query("update public.submissions set state='pending' where kind='schedule'");
  await query(invite(3,'admin'));
  await login(3);
  const oldEdit = await create(revision);
  await query(`select public.review_submission('${original}',true)`);
  await login(2);
  await query(invite(3,'editor'));
  await login(3);
  await denied(publish(oldEdit));
  const last = await create(start);
  await login(2);
  await query(invite(3,null));
  await login(3);
  await denied(publish(last));
  await denied(start);
  assert.deepEqual(await rows(),[]);
  await login(0);
  assert.equal((await feed()).length,3);
  // Re-applying the incremental patch to a populated project must be harmless.
  await db.exec('reset role');
  const patch = readFileSync(join(__dirname,'../supabase/migrations/20261218000300_delete_news.sql'),'utf8');
  await db.exec(patch);
  const remove = (id, version) => `select public.delete_news('${id}',${version})`;
  const removeDraft = id => `select public.delete_news_draft('${id}','${JSON.stringify(content)}')`;
  for (const n of [0,1,3,5,6]) {
    await login(n);
    await denied(remove(news,4));
    await denied(removeDraft(last));
    await denied('delete from public.submissions');
  }
  await login(2);
  await denied('delete from public.publications');
  await denied('delete from public.submissions');
  assert.equal((await feed()).length,3);
  const [{id: timetable}] = await query("select id from public.publications where kind='schedule'");
  await assert.rejects(query(remove(timetable,1)),/missing or changed/);
  const timetableDraft = await create(schedule);
  await assert.rejects(query(removeDraft(timetableDraft)),/missing or changed/);
  await assert.rejects(query(removeDraft(draft)),/missing or changed/); // previously published
  await assert.rejects(query(remove(news,3)),/missing or changed/);
  await assert.rejects(query(remove(news,4)),{code:'23503'}); // drafts still linked
  assert.equal((await query("select id from public.submissions where publication_id=$1",[news])).length,4);
  await assert.rejects(query(removeDraft(stale)),/missing or changed/); // wrong contents
  for (const id of [stale, oldEdit]) {
    await query('select public.delete_news_draft(id, content) from public.submissions where id=$1',[id]);
  }
  await query(removeDraft(last));
  await assert.rejects(query(removeDraft(last)),/missing or changed/);
  await query(remove(news,4));
  await assert.rejects(query(remove(news,4)),/missing or changed/);
  assert.deepEqual(await query('select id from public.submissions where publication_id=$1',[news]),[]);
  const [{id: other}] = await query("select id from public.publications where kind='news'");
  await query(`select public.set_news_archived('${other}',1,true)`);
  await query(remove(other,2));
  assert.deepEqual((await feed()).map(r=>r.id),[timetable]);
  assert.deepEqual(await query("select id from public.submissions where kind='news'"),[]);
  assert.equal((await rows()).length,2);
  console.log('PASS admin deletion, unpublished revisions, stale records, archive history and schedule isolation');
  await db.close();
  console.log('PASS invitation-only roles, drafts, direct news, bilingual fields, admin edits, archive, schedules and revocation');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
