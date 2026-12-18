-- Run as the migration owner on a new Supabase project. Never expose school_private via PostgREST.
begin;
create schema school_private;
revoke all on schema school_private from public, anon, authenticated;
grant usage on schema school_private to authenticated;

-- Provision only from a trusted invitation workflow. No client writes or user metadata.
create table school_private.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('editor', 'admin'))
);
alter table school_private.staff enable row level security;
revoke all on school_private.staff from public, anon, authenticated;

create function school_private.current_role_name() returns text
language sql stable security definer set search_path = '' as $$
  select staff.role from school_private.staff as staff
  join auth.users as u on u.id = staff.user_id
  where staff.user_id = auth.uid() and u.invited_at is not null
    and u.email_confirmed_at is not null;
$$;
revoke all on function school_private.current_role_name() from public, anon, authenticated;
grant execute on function school_private.current_role_name() to authenticated;

-- The only visitor-facing data. No author, reviewer or draft fields here.
create table public.publications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('news', 'schedule')),
  content jsonb not null check (jsonb_typeof(content) = 'object' and content <> '{}'::jsonb),
  version integer not null default 1,
  published_at timestamptz not null default now(),
  unique (id, kind)
);
alter table public.publications enable row level security;
revoke all on public.publications from public, anon, authenticated;
grant select on public.publications to anon, authenticated;
create policy read_published on public.publications for select to anon, authenticated using (true);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid(),
  kind text not null check (kind in ('news', 'schedule')),
  content jsonb not null check (jsonb_typeof(content) = 'object' and content <> '{}'::jsonb),
  publication_id uuid,
  base_version integer,
  state text not null default 'draft' check (state in ('draft','pending','approved','rejected')),
  reviewer_id uuid,
  reviewed_at timestamptz,
  foreign key (publication_id, kind) references public.publications(id, kind),
  check ((publication_id is null) = (base_version is null)),
  check (reviewer_id is null or reviewer_id <> author_id)
);
alter table public.submissions enable row level security;
revoke all on public.submissions from public, anon, authenticated;
grant select on public.submissions to authenticated;
grant insert (kind, content, publication_id, base_version) on public.submissions to authenticated;
grant update (content, state) on public.submissions to authenticated;

create policy staff_read on public.submissions for select to authenticated using (
  (select school_private.current_role_name()) = 'admin'
  or ((select school_private.current_role_name()) = 'editor' and author_id = (select auth.uid()))
);
create policy own_new_draft on public.submissions for insert to authenticated with check (
  (select school_private.current_role_name()) in ('editor','admin')
  and author_id = (select auth.uid()) and state = 'draft'
);
create policy own_edit_or_submit on public.submissions for update to authenticated using (
  (select school_private.current_role_name()) in ('editor','admin')
  and author_id = (select auth.uid()) and state = 'draft'
) with check (
  author_id = (select auth.uid()) and state in ('draft','pending')
);

-- Lock the submitted content before review. Fail closed for a missing or revoked staff role.
create function public.review_submission(submission_id uuid, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  item public.submissions%rowtype;
  target_id uuid;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  select * into strict item from public.submissions where id = submission_id for update;
  if item.state <> 'pending' or item.author_id = auth.uid() or approve is null then
    raise exception 'Requires a pending submission and an independent decision' using errcode = '42501';
  end if;

  if approve then
    if item.publication_id is null then
      insert into public.publications (kind, content) values (item.kind, item.content)
        returning id into target_id;
    else
      update public.publications set content = item.content, version = version + 1, published_at = now()
        where id = item.publication_id and version = item.base_version and kind = item.kind;
      if not found then
        raise exception 'Stale revision. Review the current publication first.';
      end if;
    end if;
  end if;

  update public.submissions set
    state = case when approve then 'approved' else 'rejected' end,
    reviewer_id = auth.uid(), reviewed_at = now(),
    publication_id = coalesce(target_id, item.publication_id),
    base_version = case when target_id is not null then 0 else item.base_version end
    where id = item.id;
end;
$$;
revoke all on function public.review_submission(uuid, boolean) from public, anon, authenticated;
grant execute on function public.review_submission(uuid, boolean) to authenticated;
commit;
