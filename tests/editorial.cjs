// Isolated PostgreSQL with minimal Supabase Auth fixtures. No network or credentials.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');

async function fixture() {
  const db = new PGlite();
  const query = async (sql, args = []) => (await db.query(sql, args)).rows;
  const denied = async statement => assert.rejects(query(statement), { code: '42501' });
  const uid = n => '00000000-0000-4000-8000-00000000000' + n;
  async function login(n) {
    await db.exec('reset role');
    await query("select set_config('request.jwt.claim.sub', $1, false)", [n ? uid(n) : '']);
    await db.exec(n ? 'set role authenticated' : 'set role anon');
  }
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    grant usage on schema auth to authenticated, anon;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create table auth.users(id uuid primary key, invited_at timestamptz, email_confirmed_at timestamptz);
    insert into auth.users values
      ('${uid(1)}', now(), now()), ('${uid(2)}', now(), now()), ('${uid(3)}', now(), now()),
      ('${uid(4)}', null, now()), ('${uid(5)}', now(), null), ('${uid(6)}', now(), now());
    alter table auth.users add column email varchar(255), add column deleted_at timestamptz;
    update auth.users set email='user' || right(id::text,1) || '@example.org';
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  return { db, query, denied, login, uid };
}

async function check() {
  const { db, query, denied, login, uid } = await fixture();
  const migration = join(__dirname, '../supabase/migrations/20261218000100_editorial.sql');
  await db.exec(readFileSync(migration, 'utf8'));
  await db.exec(`insert into school_private.staff values
    ('${uid(1)}','editor'), ('${uid(2)}','admin'), ('${uid(3)}','editor'),
    ('${uid(4)}','editor'), ('${uid(5)}','editor')`);

  const draft = `insert into public.submissions(kind, content)
    values ('news','{"es":"Ejemplo","en":"Sample"}') returning id`;
  const visible = "select kind, content, version from public.publications order by kind";
  const approve = id => `select public.review_submission('${id}',true)`;
  const submit = id => query("update public.submissions set state='pending' where id=$1 returning id", [id]);
  for (const user of [0,4,5,6]) {
    await login(user);
    await denied(draft);
  }
  await login(1);
  const [{id: news}] = await query(draft);
  await denied("update school_private.staff set role='admin'");
  await denied(`insert into public.submissions(kind,content,state) values('news','{"a":1}','approved')`);
  await denied("update public.submissions set state='approved'");
  await denied(`update public.submissions set author_id='${uid(2)}'`);
  await denied(`insert into public.publications(kind,content) values('news','{"a":1}')`);
  await denied(approve(news));
  assert.equal((await query(`update public.submissions set content='{"es":"Prueba","en":"Test"}' returning id`)).length, 1);

  await login(3);
  assert.deepEqual(await query('select * from public.submissions'), []);
  assert.deepEqual(await submit(news), []);
  await login(2);
  await denied(approve(news)); // still a draft
  await login(1);
  assert.equal((await submit(news)).length, 1);
  assert.deepEqual(await query(`update public.submissions set content='{"es":"Cambio"}' returning id`), []);
  await denied(approve(news));
  await login(0);
  await denied('select * from public.submissions');
  await denied(approve(news));
  assert.deepEqual(await query(visible), []);

  await login(2);
  await denied(`update public.publications set content='{"a":1}'`);
  await query(approve(news));
  await denied(approve(news));
  const [{id: own}] = await query(draft);
  await submit(own);
  await denied(approve(own));
  await login(0);
  assert.deepEqual(await query(visible), [{kind: 'news', content: {es:'Prueba', en:'Test'}, version:1}]);

  await login(1);
  const [{id: initial}] = await query(`insert into public.submissions(kind,content)
    values ('schedule','{"group":"1A","time":"07:45"}') returning id`);
  await submit(initial);
  await login(2);
  await query(approve(initial));
  await login(1);
  const changes = await query(`insert into public.submissions(kind,content,publication_id,base_version)
    select kind,'{"group":"1A","time":"09:15"}',id,version from public.publications
    cross join generate_series(1,3) where kind='schedule' returning id`);
  for (const {id} of changes) await submit(id);
  await login(2);
  await query('select public.review_submission($1,false)', [changes[0].id]);
  await denied(approve(changes[0].id));
  await login(0);
  assert.equal((await query(visible))[1].content.time, '07:45');
  await login(2);
  await query(approve(changes[1].id));
  await assert.rejects(query(approve(changes[2].id)), /Stale revision/);
  await login(0);
  assert.deepEqual((await query(visible))[1], {kind:'schedule',content:{group:'1A',time:'09:15'},version:2});
  await db.exec(`reset role; delete from school_private.staff where user_id='${uid(2)}'`);
  await login(2);
  await denied(approve(changes[2].id));
  await denied(draft);
  await db.close();
  console.log('PASS invitation checks, role isolation, review, rejection and version conflicts');
}

module.exports = fixture;
if (require.main === module) check().catch(error => { console.error(error); process.exitCode = 1; });
