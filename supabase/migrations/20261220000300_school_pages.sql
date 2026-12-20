-- IPEM 187 | Independent school and contact pages. Requires the news media module.
begin;
do $$
begin
  if to_regprocedure('school_private.valid_media(jsonb)') is null or not exists (
    select from storage.buckets where id='ipem-news' and public=false
  ) then raise exception 'Install news media first'; end if;
end;
$$;

create table if not exists school_private.school_pages (
  page_name text primary key check (page_name in ('about','contact')),
  revision integer not null default 0,
  draft jsonb,
  published jsonb
);
alter table school_private.school_pages enable row level security;
revoke all on school_private.school_pages from public,anon,authenticated;
insert into school_private.school_pages(page_name) values ('about'),('contact') on conflict do nothing;

create or replace function public.get_school_pages() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(page_name,published) from school_private.school_pages;
$$;
revoke all on function public.get_school_pages() from public,anon,authenticated;
grant execute on function public.get_school_pages() to anon,authenticated;

-- Only the current public gallery authorizes guest reads of school photos.
do $$
begin
  if not exists (select from pg_policies where schemaname='storage' and tablename='objects'
      and policyname='ipem_school_photo_read') then
    create policy ipem_school_photo_read on storage.objects for select to anon,authenticated
      using (bucket_id='ipem-news' and ((select public.get_school_pages())->'about'->'media') ? name);
  end if;
end;
$$;

create or replace function school_private.check_school_page(part text, doc jsonb, publishing boolean)
returns void language plpgsql set search_path='' as $$
declare
  keys text[] := case when part='about' then array['title_es','title_en','body_es','body_en']
    else array['address','phone','phone2','email','hours_es','hours_en','instagram','facebook','youtube'] end;
  k text;
  v text;
begin
  if doc is null or jsonb_typeof(doc)<>'object' then
    raise exception 'Missing content' using errcode='22023';
  end if;
  if not (doc ?& keys) or (doc-keys) - 'media' <> '{}'::jsonb
     or (part='contact' and doc ? 'media') then
    raise exception 'Invalid page fields' using errcode='22023';
  end if;
  foreach k in array keys loop
    v:=doc->>k;
    if jsonb_typeof(doc->k)<>'string' or length(v)>(case
      when k like 'body_%' then 20000 when k like 'title_%' then 180
      when k like 'phone%' then 32 when k='email' then 254 else 300 end) then
      raise exception 'Invalid page text' using errcode='22023';
    end if;
  end loop;
  if part='about' then
    if publishing and school_private.valid_news(doc) is not true then
      raise exception 'Complete both translations' using errcode='22023';
    end if;
    if doc ? 'media' then
      if school_private.valid_media(doc->'media') is not true then
        raise exception 'Invalid photo list' using errcode='23514';
      end if;
      if exists (
        select from jsonb_array_elements_text(doc->'media') as files(path)
        where files.path not like '%.jpg' or not exists (
          select from storage.objects o where o.bucket_id='ipem-news' and o.name=files.path
            and o.metadata->>'mimetype'='image/jpeg'
        )
      ) then raise exception 'Photo unavailable' using errcode='23514'; end if;
    end if;
  else
    if publishing and (
      not exists (select from jsonb_each_text(doc) where value ~ '[^[:space:]]')
      or ((doc->>'hours_es' ~ '[^[:space:]]') <> (doc->>'hours_en' ~ '[^[:space:]]'))
    ) then raise exception 'Incomplete contact page' using errcode='22023'; end if;
    foreach k in array array['phone','phone2'] loop
      v:=doc->>k;
      if v<>'' and (v !~ '^[+]?[0-9() .-]+$' or length(regexp_replace(v,'[^0-9]','','g')) not between 6 and 15) then
        raise exception 'Invalid phone' using errcode='22023';
      end if;
    end loop;
    if doc->>'email'<>'' and doc->>'email' !~ '^[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$' then
      raise exception 'Invalid email' using errcode='22023';
    end if;
    foreach k in array array['instagram','facebook','youtube'] loop
      v:=doc->>k;
      if v<>'' and v !~ ('^https://(www[.])?'||k||'[.]com/[a-zA-Z0-9_@./-]+$') then
        raise exception 'Invalid social profile' using errcode='22023';
      end if;
    end loop;
  end if;
end;
$$;
revoke all on function school_private.check_school_page(text,jsonb,boolean) from public,anon,authenticated;

create or replace function public.manage_school_page(
  part text, action text, expected integer default null, doc jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item school_private.school_pages%rowtype;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administration only' using errcode='42501';
  end if;
  select * into item from school_private.school_pages where page_name=part for update;
  if not found or action is null or action not in ('read','save','publish','discard','withdraw') then
    raise exception 'Invalid page action' using errcode='22023';
  end if;
  if action='read' then return to_jsonb(item); end if;
  if item.revision is distinct from expected then
    raise exception 'Page changed' using errcode='P0001';
  end if;
  if action in ('save','publish') then
    perform school_private.check_school_page(part,doc,action='publish');
  elsif (action='discard' and item.draft is null) or (action='withdraw' and item.published is null) then
    raise exception 'Invalid page transition' using errcode='22023';
  end if;
  update school_private.school_pages set
    draft=case when action='save' then doc when action='withdraw' then coalesce(draft,published) end,
    published=case when action='publish' then doc when action<>'withdraw' then published end,
    revision=revision+1
    where page_name=part returning * into item;
  return to_jsonb(item);
end;
$$;
revoke all on function public.manage_school_page(text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.manage_school_page(text,text,integer,jsonb) to authenticated;
commit;
select 'IPEM 187' as project,'school pages ready' as result;
