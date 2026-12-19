-- Run only as project owner after inviting the verified first administrator.
-- Replace the all-zero UUID with their User UID from Authentication > Users.
do $$
declare
  first_admin uuid := '00000000-0000-0000-0000-000000000000';
begin
  lock table school_private.staff in share row exclusive mode;
  if exists (select from school_private.staff where role = 'admin') then
    raise exception 'An administrator already exists. No changes made.';
  end if;
  if not exists (
    select from auth.users where id = first_admin and invited_at is not null
  ) then
    raise exception 'Check the invited user UID. No changes made.';
  end if;
  insert into school_private.staff (user_id, role) values (first_admin, 'admin');
end;
$$;
select 'IPEM 187' as project, 'first admin assigned' as result;
