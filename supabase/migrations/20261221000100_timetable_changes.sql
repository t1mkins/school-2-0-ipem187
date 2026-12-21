-- IPEM 187 · 1.8. Run after planner.sql. The weekly row serializes both editors.
begin;
alter table school_private.planner
  add column if not exists changes_draft jsonb,
  add column if not exists changes_live jsonb not null default '[]'::jsonb;

create or replace function school_private.active_changes(items jsonb)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(value order by n),'[]'::jsonb)
  from jsonb_array_elements(items) with ordinality as c(value,n)
  where greatest(value->>'date',value->>'target') >=
    to_char(now() at time zone 'America/Argentina/Cordoba','YYYY-MM-DD');
$$;
revoke all on function school_private.active_changes(jsonb) from public,anon,authenticated;

create or replace function public.get_school_planner() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(section,published) || jsonb_build_object('changes',
    (select changes_live from school_private.planner where section='schedule'))
  from school_private.planner;
$$;
revoke all on function public.get_school_planner() from public;
grant execute on function public.get_school_planner() to anon,authenticated;

create or replace function school_private.check_changes(base jsonb, items jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb;
  lesson jsonb;
  lookup jsonb;
  fields constant text[]:=array['id','lesson','date','action','target','start','end','title_es','title_en','room','teacher'];
  clock_pattern constant text:='^([01][0-9]|2[0-3]):[0-5][0-9]$';
  date_pattern constant text:='^20[0-9]{2}-[0-9]{2}-[0-9]{2}$';
begin
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Expected list' using errcode='22023';
  end if;
  if jsonb_array_length(items)>2000 or octet_length(items::text)>2000000 then
    raise exception 'List too long' using errcode='22023';
  end if;
  select jsonb_object_agg(value->>'id',value) into lookup from jsonb_array_elements(base);
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item)<>'object' or not (item ?& fields) or item-fields<>'{}'::jsonb
       or exists(select from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or item->>'id' !~ '^[a-f0-9]{32}$' or item->>'action' not in ('cancel','replace','move')
       or item->>'date' !~ date_pattern or item->>'target' !~ date_pattern
       or item->>'start' !~ clock_pattern or item->>'end' !~ clock_pattern or item->>'start'>=item->>'end'
       or length(btrim(item->>'title_es')) not between 1 and 120
       or length(btrim(item->>'title_en')) not between 1 and 120
       or length(item->>'room')>40 or length(item->>'teacher')>80 then
      raise exception 'Invalid fields' using errcode='22023';
    end if;
    lesson:=lookup->(item->>'lesson');
    if lesson is null or lesson->>'kind'<>'lesson'
       or extract(isodow from (item->>'date')::date)<>(lesson->>'day')::int+1
       or extract(isodow from (item->>'target')::date)>5
       or ((item->>'action'='move') is distinct from
           (item->>'date'<>item->>'target' or item->>'start'<>lesson->>'start' or item->>'end'<>lesson->>'end'))
       or ((item->>'action'='replace') is distinct from
           (item-'id'-'date'-'action'-'lesson'-'target'-'start'-'end' <>
            lesson-'id'-'group'-'day'-'shift'-'kind'-'start'-'end')) then
      raise exception 'Invalid lesson or change' using errcode='22023';
    end if;
  end loop;
  if exists(select from jsonb_array_elements(items) group by value->>'id' having count(*)>1)
     or exists(select from jsonb_array_elements(items) group by value->>'lesson',value->>'date' having count(*)>1) then
    raise exception 'Duplicate change' using errcode='22023';
  end if;
  -- Evaluate the resulting periods only on affected dates, including breaks.
  if exists (
    with changes as (
      select value as c,lookup->(value->>'lesson') as src from jsonb_array_elements(items)
    ), dates as (
      select distinct c->>'target' as d,src->>'group' as g,src->>'shift' as s from changes
      where c->>'action'='move'
    ), periods as (
      select d,g,s,b->>'start' as a,b->>'end' as z from dates
      join jsonb_array_elements(base) as r(b) on b->>'group'=g and b->>'shift'=s
        and (b->>'day')::int+1=extract(isodow from d::date)
      where not exists(select from changes where c->>'lesson'=b->>'id' and c->>'date'=d and c->>'action'<>'replace')
      union all
      select c->>'target',src->>'group',src->>'shift',c->>'start',c->>'end' from changes where c->>'action'='move'
    )
    select from (select a,lag(z) over (partition by d,g,s order by a) as prior_end from periods) timeline
    where a<prior_end
  ) then raise exception 'Overlapping periods' using errcode='23P01'; end if;
end;
$$;
revoke all on function school_private.check_changes(jsonb,jsonb) from public,anon,authenticated;

create or replace function public.manage_school_plan(
  part text, action text, expected integer default null, items jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  plan school_private.planner%rowtype;
  pending jsonb;
  live jsonb;
  current_items jsonb;
begin
  if school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  select * into plan from school_private.planner where section=
    case when part='changes' then 'schedule' else part end for update;
  if not found or action is null or action not in ('read','save','publish','discard') then
    raise exception 'Unknown operation' using errcode='22023';
  end if;
  pending:=case when part='changes' then plan.changes_draft else plan.draft end;
  live:=case when part='changes' then plan.changes_live else plan.published end;
  if action<>'read' then
    if expected is distinct from plan.revision then raise exception 'Reload' using errcode='P0001'; end if;
    if action<>'save' and pending is null then raise exception 'No draft' using errcode='22023'; end if;
    if action in ('save','publish') then
      if action='save' then pending:=items; end if;
      if part='changes' then
        perform school_private.check_changes(plan.published,pending);
      else
        perform school_private.check_plan(part,pending);
      end if;
    end if;
    if action='publish' then
      if part='schedule' then
        -- Retire elapsed exceptions when a new weekly version replaces the old one.
        plan.changes_live:=school_private.active_changes(plan.changes_live);
        if plan.changes_draft is not null then
          plan.changes_draft:=school_private.active_changes(plan.changes_draft);
        end if;
        current_items:=plan.changes_live || coalesce(plan.changes_draft,'[]'::jsonb);
        if exists (
          select from jsonb_array_elements(current_items) as x(c)
            join jsonb_array_elements(plan.published) as y(b) on c->>'lesson'=b->>'id'
            where not pending @> jsonb_build_array(b)
        ) then raise exception 'Resolve dated changes first' using errcode='23503'; end if;
        perform school_private.check_changes(pending,plan.changes_live);
        if plan.changes_draft is not null then perform school_private.check_changes(pending,plan.changes_draft); end if;
      end if;
      live:=pending;
    end if;
    if action<>'save' then pending:=null; end if;
    if part='changes' then
      plan.changes_draft:=pending;
      plan.changes_live:=live;
    else
      plan.draft:=pending;
      plan.published:=live;
    end if;
    update school_private.planner set draft=plan.draft,published=plan.published,
      changes_draft=plan.changes_draft,changes_live=plan.changes_live,revision=plan.revision+1
      where section=plan.section returning * into plan;
  end if;
  if part='changes' then
    return jsonb_build_object('section',part,'revision',plan.revision,'draft',pending,'published',live,'base',plan.published);
  end if;
  return (to_jsonb(plan)-'changes_draft'-'changes_live') ||
    case when part='schedule' then jsonb_build_object('changes',plan.changes_live) else '{}'::jsonb end;
end;
$$;
revoke all on function public.manage_school_plan(text,text,integer,jsonb) from public,anon;
grant execute on function public.manage_school_plan(text,text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select 'IPEM 187' as project,'changes ready' as result;
