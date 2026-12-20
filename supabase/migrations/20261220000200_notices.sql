-- IPEM 187 | Notices. Requires the staff and news media migrations.
begin;
do $$
begin
  if to_regprocedure('school_private.valid_media(jsonb)') is null or not exists (
    select from storage.buckets where id='ipem-news' and public=false
  ) then raise exception 'Install news media first'; end if;
end;
$$;

create table if not exists school_private.notices (
  id uuid primary key default gen_random_uuid(),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  draft jsonb,
  published jsonb,
  check (draft is not null or published is not null)
);
alter table school_private.notices enable row level security;
revoke all on school_private.notices from public,anon,authenticated;

-- Both the public feed and file policy use the same inclusive local dates.
create or replace function school_private.active_notices()
returns table(id uuid,content jsonb)
language sql stable security definer set search_path='' as $$
  select n.id,n.published from school_private.notices n
  where n.published is not null
    and (n.published->>'starts')::date <= timezone('America/Argentina/Cordoba',now())::date
    and (n.published->>'ends' = '' or nullif(n.published->>'ends','')::date >= timezone('America/Argentina/Cordoba',now())::date)
  order by case n.published->>'priority' when 'urgent' then 1 when 'important' then 2
           when 'reminder' then 3 else 4 end, n.published->>'starts' desc,n.id;
$$;
revoke all on function school_private.active_notices() from public,anon,authenticated;

create or replace function public.get_school_notices() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'today',local_time::date,
    'seconds',ceil(extract(epoch from (local_time::date+1-local_time))),
    'items',coalesce((select jsonb_agg(n) from school_private.active_notices() n),'[]'::jsonb)
  ) from (select timezone('America/Argentina/Cordoba',now()) local_time) t;
$$;
revoke all on function public.get_school_notices() from public,anon,authenticated;
grant execute on function public.get_school_notices() to anon,authenticated;

create or replace function school_private.notice_file_visible(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select from school_private.active_notices() n where (n.content->'media') ? path);
$$;
revoke all on function school_private.notice_file_visible(text) from public,anon,authenticated;
grant execute on function school_private.notice_file_visible(text) to anon,authenticated;
do $$
begin
  if not exists (select from pg_policies where schemaname='storage' and tablename='objects' and policyname='ipem_notice_read') then
    create policy ipem_notice_read on storage.objects for select to anon,authenticated
      using (bucket_id='ipem-news' and school_private.notice_file_visible(name));
  end if;
end;
$$;

create or replace function public.manage_school_notice(
  action text, notice_id uuid default null, expected integer default null, doc jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  existing school_private.notices%rowtype;
  local_day date := timezone('America/Argentina/Cordoba',now())::date;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administration only' using errcode='42501';
  end if;
  if action='read' then
    return jsonb_build_object('today',local_day,'items',coalesce((
      select jsonb_agg(n order by n.updated_at desc,n.id) from school_private.notices n
    ),'[]'::jsonb));
  end if;
  if action is null or action not in ('save','publish','withdraw','discard','delete') then
    raise exception 'Invalid action' using errcode='22023';
  end if;
  if notice_id is not null then
    select * into existing from school_private.notices where id=notice_id for update;
    if not found or existing.revision is distinct from expected then
      raise exception 'Notice changed' using errcode='P0001';
    end if;
  elsif action not in ('save','publish') or expected is not null then
    raise exception 'Missing notice' using errcode='22023';
  end if;
  if action in ('save','publish') then
    if doc is null or jsonb_typeof(doc)<>'object' then
      raise exception 'Missing notice content' using errcode='22023';
    end if;
    if (school_private.valid_news(doc-array['starts','ends','priority','audience','pinned'])
      and jsonb_typeof(doc->'pinned')='boolean'
      and doc->>'priority' in ('urgent','important','info','reminder')
      and jsonb_typeof(doc->'audience')='string'
      and doc->>'audience' ~ '^(all|M|T|[1-6][AB]?)$'
      and doc->>'starts' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
      and doc->>'ends' ~ '^(20[0-9]{2}-[0-9]{2}-[0-9]{2})?$'
    ) is not true then raise exception 'Invalid notice' using errcode='22023'; end if;
    if (doc->>'starts')::date > nullif(doc->>'ends','')::date
      or (action='publish' and nullif(doc->>'ends','')::date < local_day) then
      raise exception 'Invalid date range' using errcode='22023';
    end if;
    if exists (
      select from jsonb_array_elements_text(doc->'media') as files(path)
      where not exists (
        select from storage.objects o where o.bucket_id='ipem-news' and o.name=files.path
          and o.metadata->>'mimetype'=case when files.path like '%.jpg' then 'image/jpeg' else 'application/pdf' end
      )
    ) then raise exception 'Attachment unavailable' using errcode='23514'; end if;
  end if;
  if action='delete' then
    delete from school_private.notices where id=notice_id;
  elsif notice_id is null then
    insert into school_private.notices(draft,published)
    values (case when action='save' then doc end,case when action='publish' then doc end);
  else
    if (action='discard' and (existing.draft is null or existing.published is null))
       or (action='withdraw' and existing.published is null) then
      raise exception 'Invalid transition' using errcode='22023';
    end if;
    update school_private.notices set
      draft=case when action='save' then doc when action='withdraw' then coalesce(draft,published) end,
      published=case when action='publish' then doc when action<>'withdraw' then published end,
      revision=revision+1, updated_at=now()
    where id=notice_id;
  end if;
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.manage_school_notice(text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.manage_school_notice(text,uuid,integer,jsonb) to authenticated;
commit;
select 'IPEM 187' as project,'avisos ready' as result;
