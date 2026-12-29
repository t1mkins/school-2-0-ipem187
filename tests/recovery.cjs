// Local-only restore test. Never submit SQL to an external database.
const { PGlite } = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const fixture = require('./editorial.cjs');
const dir = process.argv[2];
const read = name => readFileSync(join(dir, name));
let stage = 'manifest';

async function run() {
  const start = performance.now();
  const checked=new Set();
  for (const line of read('SHA256SUMS').toString().trim().split('\n')) {
    const [digest, filename] = line.split('  ');
    assert.match(filename, /^(?:media\/)?[\w-][\w.-]*$/);
    assert.ok(!checked.has(filename));
    assert.ok(createHash('sha256').update(read(filename)).digest('hex') === digest);
    checked.add(filename);
  }
  for(const file of ['public.json','restore-public.sql','site.zip','source.zip','snapshot.txt','README.ru.txt'])
    assert.ok(checked.has(file));
  const bytes = read('public.json');
  const data = JSON.parse(bytes);
  assert.equal(data.format,1);
  for(const file of data.media)assert.ok(checked.has('media/'+file));
  const template = readFileSync(join(__dirname, '../scripts/restore-public.sql'), 'utf8');
  const sql = template.replace('__SNAPSHOT_HEX__', bytes.toString('hex'));
  assert.ok(sql === read('restore-public.sql').toString());
  stage = 'schema';
  const { db, login, query, uid } = await fixture();
  // Supabase-specific Storage tables are fixtures. Use Storage upload in real projects.
  await db.exec(`
    create schema storage;
    grant usage on schema storage to anon, authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,owner_id text,metadata jsonb,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
  `);
  const migrations = join(__dirname, '../supabase/migrations');
  for (const name of readdirSync(migrations).filter(x => x.endsWith('.sql')).sort()) {
    stage = name;
    await db.exec(readFileSync(join(migrations, name), 'utf8'));
  }
  async function blocked(message) {
    await assert.rejects(db.exec(sql), e => e.message.includes(message));
    await db.exec('rollback');
  }
  stage = 'missing media';
  if (data.media.length) {
    await blocked('Missing private bucket or media');
    assert.equal((await query('select id from public.publications')).length, 0);
  }
  for (const file of data.media) {
    assert.match(file, /^[a-f0-9]{32}\.(jpg|pdf)$/);
    assert.ok(read('media/' + file).length);
    const mime = file.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf';
    await query("insert into storage.objects values('ipem-news',$1,null,$2)", [file, JSON.stringify({mimetype:mime})]);
  }
  stage = 'import';
  await db.exec(sql);
  stage = 'duplicate';
  await blocked('Requires a fresh IPEM database');
  await login(0);
  stage = 'guest news';
  const rows = await query(`select id,content,version,byline,published_at from public.publications
    where kind='news' order by published_at desc,id asc`);
  const normalize = list => list.map(r => ({...r,published_at:new Date(r.published_at).toISOString()}));
  assert.ok(isDeepStrictEqual(normalize(rows), normalize(data.news)));
  let active = [];
  for (const section of ['planner','pages','notices']) {
    stage = 'guest ' + section;
    const [{result}] = await query('select public.get_school_' + section + '() as result');
    if (section === 'notices') {
      active = data.notices.filter(({content:c}) => c.starts <= result.today && (!c.ends || c.ends >= result.today));
      assert.ok(isDeepStrictEqual(result.items, active));
    } else assert.ok(isDeepStrictEqual(result, data[section]));
  }
  stage = 'guest files';
  const names = (await query("select name from storage.objects where bucket_id='ipem-news'")).map(r => r.name);
  const docs = [...data.news, ...active];
  const visible = new Set([...docs.map(r => r.content), data.pages.about].flatMap(d => d?.media || []));
  assert.ok(isDeepStrictEqual(new Set(names), visible));
  console.log('Public restore, guest checks and import guards passed, ms:', Math.round(performance.now() - start));
  await db.close();

  // Independent in-memory exercise on fictitious accounts only.
  stage = 'synthetic draft';
  const f = await fixture();
  await f.db.exec(require('../scripts/setup-sql.cjs')());
  await f.query("insert into school_private.staff values ($1,'editor'),($2,'admin')",[uid(1),uid(2)]);
  await f.login(1);
  await f.query(`insert into public.submissions(kind,content) values('news','{"title_es":"Ejemplo"}')`);
  await f.db.exec('reset role');
  const blob = await f.db.dumpDataDir('gzip');
  await f.db.close();
  const copy = new PGlite({loadDataDir:blob});
  assert.deepEqual((await copy.query('select role from school_private.staff order by role')).rows,
    [{role:'admin'},{role:'editor'}]);
  assert.equal((await copy.query("select id from public.submissions where state='draft'")).rows.length,1);
  await copy.exec('set role anon');
  await assert.rejects(copy.query('select * from public.submissions'), {code:'42501'});
  await copy.close();
  console.log('Synthetic role and draft recovery passed');
}
run().catch(e => {
  console.error('Failed at', stage, e.code ?? e.name);
  process.exitCode = 1;
});
