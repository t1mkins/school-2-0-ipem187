-- IPEM 187 | Upgrade an existing portal. Running this file deletes no records.
begin;

-- Require the current draft contents so a second administrator cannot delete
-- a draft that was changed or published since opening the panel.
create or replace function public.delete_news_draft(draft_id uuid, expected_content jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  delete from public.submissions
    where id = draft_id and kind = 'news' and state = 'draft' and content = expected_content;
  if not found then
    raise exception 'Draft missing or changed. Reload the list.';
  end if;
end;
$$;
revoke all on function public.delete_news_draft(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.delete_news_draft(uuid,jsonb) to authenticated;

-- Lock the parent before checking dependencies. The FK prevents concurrent
-- inserts of revisions while we remove the finished versions and publication.
create or replace function public.delete_news(news_id uuid, expected_version integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  perform 1 from public.publications
    where id = news_id and kind = 'news' and version = expected_version for update;
  if not found then
    raise exception 'News missing or changed. Reload the list.';
  end if;
  if exists (
    select 1 from public.submissions
    where publication_id = news_id and kind = 'news' and state in ('draft','pending')
  ) then
    raise exception 'Unfinished news revision' using errcode = '23503';
  end if;
  delete from public.submissions
    where publication_id = news_id and kind = 'news' and state in ('approved','rejected');
  delete from public.publications
    where id = news_id and kind = 'news' and version = expected_version;
end;
$$;
revoke all on function public.delete_news(uuid,integer) from public, anon, authenticated;
grant execute on function public.delete_news(uuid,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
select 'IPEM 187' as project, 'news deletion ready' as result;
