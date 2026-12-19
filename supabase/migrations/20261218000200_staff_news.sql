-- Apply after 20261218000100_editorial.sql. The original schedule review remains
-- available to administrators. Staff invitations are issued by a trusted operator.
begin;

-- Only an administrator can assign a role to an invited account. A null role
-- revokes editorial access, including for an existing session.
create function public.set_staff_role(account_id uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if school_private.current_role_name() is distinct from 'admin'
     or account_id is null or account_id = auth.uid() then
    raise exception 'Another administrator is required' using errcode = '42501';
  end if;
  if new_role is null then
    delete from school_private.staff where user_id = account_id;
    return;
  end if;
  if new_role not in ('editor','admin') or not exists (
    select 1 from auth.users where id = account_id and invited_at is not null
  ) then
    raise exception 'Valid role and invited account required' using errcode = '22023';
  end if;
  insert into school_private.staff(user_id, role) values (account_id, new_role)
    on conflict (user_id) do update set role = excluded.role;
end;
$$;
revoke all on function public.set_staff_role(uuid,text) from public, anon, authenticated;
grant execute on function public.set_staff_role(uuid,text) to authenticated;

create function public.my_staff_role() returns text
language sql stable security invoker set search_path = '' as $$
  select school_private.current_role_name();
$$;
revoke all on function public.my_staff_role() from public, anon, authenticated;
grant execute on function public.my_staff_role() to authenticated;

-- Editors can only create independent news drafts. Recheck scope on reads and
-- writes so a former administrator cannot finish a previously started revision.
alter policy staff_read on public.submissions using (
  (select school_private.current_role_name()) = 'admin' or (
    (select school_private.current_role_name()) = 'editor'
    and author_id = (select auth.uid()) and kind = 'news' and state = 'draft'
    and publication_id is null
  )
);
alter policy own_new_draft on public.submissions with check (
  author_id = (select auth.uid()) and state = 'draft' and (
    (select school_private.current_role_name()) = 'admin' or (
      (select school_private.current_role_name()) = 'editor'
      and kind = 'news' and publication_id is null
    )
  )
);
alter policy own_edit_or_submit on public.submissions using (
  state = 'draft' and (
    (select school_private.current_role_name()) = 'admin' or (
      (select school_private.current_role_name()) = 'editor'
      and author_id = (select auth.uid()) and kind = 'news' and publication_id is null
    )
  )
) with check (
  ((select school_private.current_role_name()) = 'admin'
    and (state = 'draft' or (kind = 'schedule' and state = 'pending'))) or (
    (select school_private.current_role_name()) = 'editor'
    and author_id = (select auth.uid()) and state = 'draft'
    and kind = 'news' and publication_id is null
  )
);

-- Drafts may be incomplete. Only these four bilingual plain-text fields can
-- enter the public news feed, including through a legacy pending review.
create function school_private.valid_news(doc jsonb) returns boolean
language sql immutable strict set search_path = '' as $$
  select case when jsonb_typeof(doc) <> 'object' then false else
    doc ?& array['title_es','body_es','title_en','body_en']
    and (doc - array['title_es','body_es','title_en','body_en']) = '{}'::jsonb
    and not exists (
      select 1 from jsonb_each(doc) as fields(k,v)
      where jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '[^[:space:]]'
        or length(v #>> '{}') > case when k like 'title%' then 180 else 20000 end
    )
  end;
$$;
revoke all on function school_private.valid_news(jsonb) from public, anon, authenticated;
alter table public.publications
  add column archived_at timestamptz,
  add constraint news_public_fields check (kind <> 'news' or school_private.valid_news(content));
alter policy read_published on public.publications using (archived_at is null);
create policy admin_archive on public.publications for select to authenticated
  using ((select school_private.current_role_name()) = 'admin');

-- Direct publication consumes the draft atomically. Editors cannot update a
-- live story, choose another author or turn an old revision into a new entry.
create function public.publish_news(draft_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor text := school_private.current_role_name();
  item public.submissions%rowtype;
  result_id uuid;
begin
  if actor is null or actor not in ('admin','editor') then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  select * into item from public.submissions
    where id = draft_id and kind = 'news' and state = 'draft'
    and (actor = 'admin' or (author_id = auth.uid() and publication_id is null))
    for update;
  if not found then
    raise exception 'News draft unavailable' using errcode = '42501';
  end if;
  if item.publication_id is null then
    insert into public.publications(kind,content) values ('news',item.content)
      returning id into result_id;
  else
    update public.publications set content = item.content, version = version + 1, published_at = now()
      where id = item.publication_id and kind = 'news' and version = item.base_version
      returning id into result_id;
    if not found then
      raise exception 'Stale news revision. Reload the current version.';
    end if;
  end if;
  update public.submissions set state = 'approved', publication_id = result_id,
    base_version = coalesce(base_version, 0) where id = draft_id;
  return result_id;
end;
$$;
revoke all on function public.publish_news(uuid) from public, anon, authenticated;
grant execute on function public.publish_news(uuid) to authenticated;

-- Keep the draft history and make removal reversible.
create function public.set_news_archived(news_id uuid, expected_version integer, archive boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if school_private.current_role_name() is distinct from 'admin' or archive is null then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  update public.publications set archived_at = case when archive then now() else null end,
    version = version + 1
    where id = news_id and kind = 'news' and version = expected_version;
  if not found then
    raise exception 'News missing or stale. Reload the current version.';
  end if;
end;
$$;
revoke all on function public.set_news_archived(uuid,integer,boolean) from public, anon, authenticated;
grant execute on function public.set_news_archived(uuid,integer,boolean) to authenticated;

commit;
