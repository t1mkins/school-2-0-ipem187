-- IPEM 187 | Optional news attachments. Requires the existing staff/news schema.
-- Creates an isolated private bucket. Does not modify any story, account or role.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('ipem-news','ipem-news',false,5242880,array['image/jpeg','application/pdf'])
  on conflict (id) do nothing;
do $$
begin
  if not exists (select from storage.buckets where id='ipem-news' and public=false
    and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','application/pdf']) then
    raise exception 'Existing ipem-news bucket has different settings. Check Storage.';
  end if;
end;
$$;

-- The client never supplies an external URL, owner ID or original filename.
create or replace function school_private.valid_media(items jsonb) returns boolean
language sql immutable strict set search_path='' as $$
  select case when jsonb_typeof(items)<>'array' then false else (
    select count(*) between 1 and 8
      and count(*)=count(distinct path)
      and count(*) filter (where path like '%.jpg')<=6
      and count(*) filter (where path like '%.pdf')<=2
      and bool_and(path ~ '^[0-9a-f]{32}[.](jpg|pdf)$')
    from jsonb_array_elements_text(items) as paths(path)
  ) end;
$$;
revoke all on function school_private.valid_media(jsonb) from public,anon,authenticated;

-- Preserve the existing bilingual validation and the constraint's function identity.
create or replace function school_private.valid_news(doc jsonb) returns boolean
language sql immutable strict set search_path='' as $$
  select case when jsonb_typeof(doc) <> 'object' then false else
    doc ?& array['title_es','body_es','title_en','body_en']
    and (doc - array['title_es','body_es','title_en','body_en','media']) = '{}'::jsonb
    and (not (doc ? 'media') or school_private.valid_media(doc->'media'))
    and not exists (
      select 1 from jsonb_each(doc - 'media') as fields(k,v)
      where jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '[^[:space:]]'
        or length(v #>> '{}') > case when k like 'title%' then 180 else 20000 end
    )
  end;
$$;
revoke all on function school_private.valid_news(jsonb) from public,anon,authenticated;

-- Check even incomplete drafts. An editor cannot attach files from a colleague's draft.
create or replace function school_private.check_news_media() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  actor text := school_private.current_role_name();
begin
  if new.kind <> 'news' or not (new.content ? 'media') then return new; end if;
  if not school_private.valid_media(new.content->'media') then
    raise exception 'Invalid attachment list' using errcode='23514';
  end if;
  if actor is null or exists (
    select from jsonb_array_elements_text(new.content->'media') as paths(path)
    where not exists (
      select from storage.objects o where o.bucket_id='ipem-news' and o.name=paths.path
      and (actor='admin' or o.owner_id=auth.uid()::text)
      and o.metadata->>'mimetype'=case when paths.path like '%.jpg' then 'image/jpeg' else 'application/pdf' end
    )
  ) then
    raise exception 'Attachment unavailable' using errcode='P0001';
  end if;
  return new;
end;
$$;
revoke all on function school_private.check_news_media() from public,anon,authenticated;
create or replace trigger check_news_media before insert or update of content on public.submissions
  for each row execute function school_private.check_news_media();

-- Never grant anonymous access to unpublished files. Paths are immutable.
drop policy if exists ipem_news_read on storage.objects;
create policy ipem_news_read on storage.objects for select to anon,authenticated using (
  bucket_id='ipem-news' and exists (
    select from public.publications p where p.kind='news' and p.archived_at is null
      and (p.content->'media') ? storage.objects.name
  )
);
drop policy if exists ipem_news_staff on storage.objects;
create policy ipem_news_staff on storage.objects for select to authenticated using (
  bucket_id='ipem-news' and (
    (select school_private.current_role_name())='admin' or
    ((select school_private.current_role_name())='editor' and owner_id=(select auth.uid())::text)
  )
);
drop policy if exists ipem_news_upload on storage.objects;
create policy ipem_news_upload on storage.objects for insert to authenticated with check (
  bucket_id='ipem-news' and owner_id=(select auth.uid())::text
  and (select school_private.current_role_name()) in ('admin','editor')
  and name ~ '^[0-9a-f]{32}[.](jpg|pdf)$'
);
commit;
select 'IPEM 187' as project,'news media ready' as result;
