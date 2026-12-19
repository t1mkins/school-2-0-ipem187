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
  await db.close();
  console.log('PASS invitation-only roles, drafts, direct news, bilingual fields, admin edits, archive, schedules and revocation');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
