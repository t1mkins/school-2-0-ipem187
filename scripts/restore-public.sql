-- Generated offline. Only for a NEW, empty project with all IPEM migrations.
-- Upload the files to the private ipem-news bucket BEFORE running this script.
begin;
lock table public.publications, public.submissions, school_private.staff,
  school_private.planner, school_private.notices, school_private.school_pages,
  school_private.site_settings in share row exclusive mode;
do $restore$
declare
  d jsonb := convert_from(decode('__SNAPSHOT_HEX__','hex'),'UTF8')::jsonb;
begin
  if auth.uid() is not null or exists (select from public.publications)
     or exists (select from public.submissions) or exists (select from school_private.staff)
     or exists (select from school_private.profiles) or exists (select from school_private.activity)
     or exists (select from school_private.notices)
     or (select count(*) from school_private.planner where revision=0 and published is null
         and (draft is null or section='faq'))<>4
     or (select count(*) from school_private.school_pages where revision=0
         and draft is null and published is null)<>2
     or not exists (select from school_private.site_settings where singleton and revision=0
         and draft is null and history='[]' and published_at is null)
  then raise exception 'Requires a fresh IPEM database'; end if;

  if (d->>'format'='1' and d ?& array['news','notices','media']
      and (d->'planner') ?& array['calendar','schedule','exams','faq','settings']
      and (d->'pages') ?& array['about','contact']
      and d#>>'{planner,settings,mode}' in ('public','prototype')) is not true
  then raise exception 'Invalid snapshot'; end if;
  if not exists (select from storage.buckets where id='ipem-news' and not public)
    or exists (select from jsonb_array_elements_text(d->'media') f(path)
       where not exists (select from storage.objects where bucket_id='ipem-news' and name=f.path
         and metadata->>'mimetype'=case when f.path like '%.jpg' then 'image/jpeg' else 'application/pdf' end))
  then raise exception 'Missing private bucket or media'; end if;

  insert into public.publications(id,kind,content,version,published_at,byline)
    select id,'news',content,version,published_at,byline from jsonb_to_recordset(d->'news')
      as n(id uuid,content jsonb,version integer,published_at timestamptz,byline text);
  insert into school_private.notices(id,published)
    select id,content from jsonb_to_recordset(d->'notices') as n(id uuid,content jsonb);
  -- Keep the migration's sample FAQ draft only if no FAQ was published.
  update school_private.planner p set published=d->'planner'->p.section, draft=null, revision=1
    where p.revision=0 and (d->'planner'->p.section)<>'null'::jsonb
      and (d->'planner'->'settings'->'sections'->>p.section)::boolean;
  update school_private.school_pages p set published=d->'pages'->p.page_name, revision=1
    where p.revision=0 and d->'pages'->p.page_name<>'null'::jsonb;
  update school_private.site_settings s set published=s.published || (d#>'{planner,settings}'),
    revision=1, published_at=now() where singleton and revision=0;
end;
$restore$;
commit;
