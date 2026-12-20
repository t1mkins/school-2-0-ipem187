-- IPEM 187. Add to an existing portal with staff roles. Safe to run again.
begin;

create table if not exists school_private.planner (
  section text primary key check (section in ('calendar','schedule')),
  revision integer not null default 0,
  draft jsonb,
  published jsonb
);
alter table school_private.planner enable row level security;
revoke all on school_private.planner from public,anon,authenticated;
insert into school_private.planner(section) values ('calendar'),('schedule')
  on conflict (section) do nothing;

-- Only the two published snapshots are public. Null means never published.
create or replace function public.get_school_planner() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(section,published) from school_private.planner;
$$;
revoke all on function public.get_school_planner() from public;
grant execute on function public.get_school_planner() to anon,authenticated;

create or replace function school_private.check_plan(part text, items jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb;
  fields text[];
  clock_pattern constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Expected list' using errcode='22023';
  end if;
  if jsonb_array_length(items)>2000 or octet_length(items::text)>2000000 then
    raise exception 'List too long' using errcode='22023';
  end if;
  fields := case when part='calendar' then
    array['id','date','time','title_es','title_en','detail_es','detail_en']
    else array['id','group','shift','day','start','end','kind','title_es','title_en','room','teacher'] end;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item)<>'object' or not (item ?& fields) or item-fields<>'{}'::jsonb
       or exists(select from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or item->>'id' !~ '^[a-f0-9]{32}$'
       or length(btrim(item->>'title_es')) not between 1 and 120
       or length(btrim(item->>'title_en')) not between 1 and 120 then
      raise exception 'Invalid fields' using errcode='22023';
    end if;
    if part='calendar' then
      if item->>'date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
         or (item->>'time'<>'' and item->>'time' !~ clock_pattern)
         or length(item->>'detail_es')>1600 or length(item->>'detail_en')>1600
         or (btrim(item->>'detail_es')='')<>(btrim(item->>'detail_en')='') then
        raise exception 'Invalid event' using errcode='22023';
      end if;
      perform (item->>'date')::date;
    else
      if item->>'group' !~ '^[1-6][AB]$' or item->>'shift' not in ('M','T')
        or item->>'day' !~ '^[0-4]$' or item->>'kind' not in ('lesson','break')
        or item->>'start' !~ clock_pattern or item->>'end' !~ clock_pattern
        or item->>'start'>=item->>'end' or length(item->>'room')>40 or length(item->>'teacher')>80 then
        raise exception 'Invalid period' using errcode='22023';
      end if;
    end if;
  end loop;
  if exists(select from jsonb_array_elements(items) group by value->>'id' having count(*)>1) then
    raise exception 'Duplicate ID' using errcode='22023';
  end if;
  if part='schedule' and exists (
    select from (
      select value->>'start' as begins, lag(value->>'end') over (
        partition by value->>'group',value->>'shift',value->>'day' order by value->>'start'
      ) as prev from jsonb_array_elements(items)
    ) slots where begins<prev
  ) then
    raise exception 'Overlapping periods' using errcode='23P01';
  end if;
end;
$$;
revoke all on function school_private.check_plan(text,jsonb) from public,anon,authenticated;

-- One shared draft per section. Lock before comparing the revision on every write.
create or replace function public.manage_school_plan(
  part text, action text, expected integer default null, items jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  plan school_private.planner%rowtype;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  select * into plan from school_private.planner where section=part for update;
  if not found or action is null or action not in ('read','save','publish','discard') then
    raise exception 'Unknown operation' using errcode='22023';
  end if;
  if action<>'read' then
    if expected is distinct from plan.revision then
      raise exception 'Reload this section' using errcode='P0001';
    end if;
    if action='save' then
      perform school_private.check_plan(part,items);
      plan.draft:=items;
    else
      if plan.draft is null then
        raise exception 'No draft' using errcode='22023';
      end if;
      if action='publish' then
        perform school_private.check_plan(part,plan.draft);
        plan.published:=plan.draft;
      end if;
      plan.draft:=null;
    end if;
    update school_private.planner set draft=plan.draft,published=plan.published,
      revision=plan.revision+1 where section=part returning * into plan;
  end if;
  return to_jsonb(plan);
end;
$$;
revoke all on function public.manage_school_plan(text,text,integer,jsonb) from public,anon;
grant execute on function public.manage_school_plan(text,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select 'IPEM 187' as project,'planner ready' as result;
