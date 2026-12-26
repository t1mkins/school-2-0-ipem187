-- IPEM 187 | Upgrade from 1.94.1. Keep school_private outside the Data API.
begin;

create table if not exists school_private.profiles (
  user_id uuid primary key references school_private.staff(user_id) on delete cascade,
  first_name text not null check (length(first_name)<=40),
  last_name text not null check (length(last_name)<=60),
  job text not null check (length(job)<=80),
  photo bytea check (octet_length(photo)<=32768),
  signature boolean not null default false,
  language text not null check (language in ('auto','es','en')),
  start_page text not null check (start_page in ('home','news','draft')),
  revision integer not null default 1
);
alter table school_private.profiles enable row level security;
revoke all on school_private.profiles from public,anon,authenticated;

-- No account id or access role is accepted from the client.
create or replace function school_private.my_school_profile(doc jsonb default null, expected integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  p school_private.profiles%rowtype;
  image bytea;
begin
  if school_private.current_role_name() is null then
    raise exception 'Staff only' using errcode='42501';
  end if;
  if doc is not null then
    if jsonb_typeof(doc)<>'object' or not (doc ?& array['first','last','job','photo','signature','language','start'])
       or doc - array['first','last','job','photo','signature','language','start'] <> '{}'::jsonb
       or jsonb_typeof(doc->'signature')<>'boolean'
       or exists(select from jsonb_each(doc-'signature') where jsonb_typeof(value)<>'string')
       or length(doc->>'photo')>43692 or (doc->>'language') not in ('auto','es','en')
       or (doc->>'start') not in ('home','news','draft') then
      raise exception 'Invalid profile' using errcode='22023';
    end if;
    if concat(doc->>'first',doc->>'last',doc->>'job') ~ '[[:cntrl:]]'
       or ((doc->>'signature')::boolean and btrim(doc->>'first')='') then
      raise exception 'Invalid name' using errcode='22023';
    end if;
    if doc->>'photo'<>'' then
      image := decode(doc->>'photo','base64');
      if octet_length(image)>32768 or substring(image from 1 for 3)<>decode('ffd8ff','hex')
        or right(encode(image,'hex'),4)<>'ffd9' then
        raise exception 'Invalid thumbnail' using errcode='22023';
      end if;
    end if;
    if expected=0 then
      insert into school_private.profiles(user_id,first_name,last_name,job,photo,signature,language,start_page)
        values(me,btrim(doc->>'first'),btrim(doc->>'last'),btrim(doc->>'job'),image,
          (doc->>'signature')::boolean,doc->>'language',doc->>'start')
        on conflict (user_id) do nothing;
    else
      update school_private.profiles set first_name=btrim(doc->>'first'),last_name=btrim(doc->>'last'),
        job=btrim(doc->>'job'),photo=image,signature=(doc->>'signature')::boolean,
        language=doc->>'language',start_page=doc->>'start',revision=revision+1
        where user_id=me and revision=expected;
    end if;
    if not found then raise exception 'Profile changed' using errcode='P0001'; end if;
  end if;
  select * into p from school_private.profiles where user_id=me;
  if not found then return jsonb_build_object('revision',0); end if;
  return jsonb_build_object('first',p.first_name,'last',p.last_name,'job',p.job,'signature',p.signature,
    'language',p.language,'start',p.start_page,'revision',p.revision,
    'photo',coalesce(replace(encode(p.photo,'base64'),chr(10),''),''));
end;
$$;
revoke all on function school_private.my_school_profile(jsonb,integer) from public,anon,authenticated;
grant execute on function school_private.my_school_profile(jsonb,integer) to authenticated;
create or replace function public.my_school_profile(doc jsonb default null, expected integer default null) returns jsonb
language sql security invoker set search_path='' as $$
  select school_private.my_school_profile(doc,expected);
$$;
revoke all on function public.my_school_profile(jsonb,integer) from public,anon,authenticated;
grant execute on function public.my_school_profile(jsonb,integer) to authenticated;

-- Freeze the original author's opt-in name at first publication. Never use
-- the approving administrator's identity or a client-supplied author string.
alter table public.publications add column if not exists byline text;
create or replace function school_private.credit_original_author() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.publications as n set byline=btrim(p.first_name||' '||p.last_name)
    from school_private.profiles as p
    where n.id=new.publication_id and n.kind='news' and n.version=1
      and p.user_id=new.author_id and p.signature and n.byline is null;
  return null;
end;
$$;
revoke all on function school_private.credit_original_author() from public,anon,authenticated;
create or replace trigger credit_original_author after update on public.submissions
for each row when (new.kind='news' and old.publication_id is null and old.state<>'approved'
  and new.state='approved' and new.publication_id is not null)
execute function school_private.credit_original_author();

-- Latest 300 recorded changes. No bodies, attachments, passwords or email snapshots.
create table if not exists school_private.activity (
  id bigint generated always as identity primary key,
  happened_at timestamptz not null default clock_timestamp(),
  actor uuid not null,
  area text not null,
  operation text not null,
  reference text
);
alter table school_private.activity enable row level security;
revoke all on school_private.activity from public,anon,authenticated;
create or replace function school_private.note_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  area_name text := tg_argv[0];
  verb text;
  ref text;
begin
  if auth.uid() is null then return null; end if;
  if area_name='news' then
    if coalesce(new.kind,old.kind)<>'news' then return null; end if;
    ref := coalesce(new.id,old.id)::text;
    if tg_op='DELETE' then verb:='delete';
    elsif tg_op='INSERT' then verb:='publish';
    elsif new.archived_at is distinct from old.archived_at then
      verb:=case when new.archived_at is null then 'restore' else 'archive' end;
    elsif new.version<>old.version then verb:='edit';
    else return null; end if;
  elsif area_name='draft' then
    if old.kind<>'news' or old.state<>'draft' then return null; end if;
    ref:=old.id::text;
    verb:='delete';
  else
    if area_name='planner' then area_name:=new.section;
    elsif area_name='pages' then area_name:=new.page_name;
    else ref:=coalesce(new.id,old.id)::text; end if;
    if tg_op='DELETE' then verb:='delete';
    elsif tg_op='INSERT' then verb:=case when new.published is null then 'save' else 'publish' end;
    elsif new.published is distinct from old.published then
      verb:=case when new.published is null then 'withdraw' else 'publish' end;
    elsif new.draft is distinct from old.draft then
      verb:=case when new.draft is null then 'discard' else 'save' end;
    else return null; end if;
  end if;
  insert into school_private.activity(actor,area,operation,reference) values(auth.uid(),area_name,verb,ref);
  delete from school_private.activity where id <=
    (select id from school_private.activity order by id desc offset 300 limit 1);
  return null;
end;
$$;
revoke all on function school_private.note_change() from public,anon,authenticated;
create or replace trigger news_activity after insert or update or delete on public.publications
  for each row execute function school_private.note_change('news');
create or replace trigger draft_activity after delete on public.submissions
  for each row execute function school_private.note_change('draft');
create or replace trigger plan_activity after update on school_private.planner
  for each row execute function school_private.note_change('planner');
create or replace trigger notice_activity after insert or update or delete on school_private.notices
  for each row execute function school_private.note_change('avisos');
create or replace trigger page_activity after update on school_private.school_pages
  for each row execute function school_private.note_change('pages');

create or replace function school_private.school_activity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administration only' using errcode='42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('at',a.happened_at,'who',u.email,
    'area',a.area,'action',a.operation,'ref',left(a.reference,8),
    'title_es',coalesce(n.content,b.draft,b.published)->>'title_es',
    'title_en',coalesce(n.content,b.draft,b.published)->>'title_en') order by a.id desc),'[]'::jsonb)
    from school_private.activity a left join auth.users u on u.id=a.actor
    left join public.publications n on a.area='news' and n.id=a.reference::uuid
    left join school_private.notices b on a.area='avisos' and b.id=a.reference::uuid);
end;
$$;
revoke all on function school_private.school_activity() from public,anon,authenticated;
grant execute on function school_private.school_activity() to authenticated;
create or replace function public.school_activity() returns jsonb
language sql stable security invoker set search_path='' as $$
  select school_private.school_activity();
$$;
revoke all on function public.school_activity() from public,anon,authenticated;
grant execute on function public.school_activity() to authenticated;
notify pgrst,'reload schema';
commit;
select 'IPEM 187' as project, 'profiles ready' as result;
