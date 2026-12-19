-- IPEM 187 | Add the staff directory and guarded role changes.
-- Installation changes functions only. It assigns no roles and sends no emails.
begin;

create or replace function public.list_staff_accounts()
returns table(account_id uuid, email text, assigned_role text, confirmed boolean, is_self boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, s.role, u.email_confirmed_at is not null, u.id = auth.uid()
    from auth.users as u
    left join school_private.staff as s on s.user_id = u.id
    where u.invited_at is not null and u.deleted_at is null and nullif(u.email,'') is not null
    order by (u.id = auth.uid()) desc, lower(u.email), u.id;
end;
$$;
revoke all on function public.list_staff_accounts() from public, anon, authenticated;
grant execute on function public.list_staff_accounts() to authenticated;

create or replace function public.change_staff_role(
  account_id uuid, expected_email text, expected_role text, new_role text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target_email text;
  previous_role text;
begin
  if school_private.current_role_name() is distinct from 'admin'
     or account_id is null or account_id = auth.uid() then
    raise exception 'Another administrator is required' using errcode = '42501';
  end if;
  if new_role is not null and new_role not in ('editor','admin') then
    raise exception 'Invalid staff role' using errcode = '22023';
  end if;

  -- Serialize all role mutations, including the original two-argument RPC.
  -- Recheck the caller after waiting so two admins cannot remove each other.
  lock table school_private.staff in share row exclusive mode;
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  select u.email::text, s.role into target_email, previous_role
    from auth.users as u
    left join school_private.staff as s on s.user_id = u.id
    where u.id = account_id and u.invited_at is not null and u.deleted_at is null
      and nullif(u.email,'') is not null;
  if not found then
    raise exception 'Invited account required' using errcode = '22023';
  end if;
  if expected_email is distinct from target_email or expected_role is distinct from previous_role then
    raise exception 'Staff account changed. Refresh the list.' using errcode = 'P0001';
  end if;
  if new_role is null then
    delete from school_private.staff where user_id = account_id;
  else
    insert into school_private.staff(user_id, role) values (account_id, new_role)
      on conflict (user_id) do update set role = excluded.role;
  end if;
end;
$$;
revoke all on function public.change_staff_role(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.change_staff_role(uuid,text,text,text) to authenticated;

-- Retain the original API for callers that have no directory snapshot.
create or replace function public.set_staff_role(account_id uuid, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_email text;
  previous_role text;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  select u.email::text, s.role into target_email, previous_role
    from auth.users as u left join school_private.staff as s on s.user_id = u.id
    where u.id = account_id;
  perform public.change_staff_role(account_id, target_email, previous_role, new_role);
end;
$$;
revoke all on function public.set_staff_role(uuid,text) from public, anon, authenticated;
grant execute on function public.set_staff_role(uuid,text) to authenticated;

notify pgrst, 'reload schema';
commit;
select 'IPEM 187' as project, 'staff roles ready' as result;
