-- IPEM 187 · 1.91. Run after planner and Contraturno.
-- Reuse the locked, versioned planner. Its public RPC projects published only.
begin;
alter table school_private.planner drop constraint if exists planner_section_check;
alter table school_private.planner add constraint planner_section_check
  check (section in ('calendar','schedule','exams'));
insert into school_private.planner(section) values ('exams') on conflict do nothing;

create or replace function school_private.validate_section(part text, items jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb;
  fields constant text[] := array['id','date','time','group','shift','title_es','title_en','room','teacher'];
begin
  if part <> 'exams' then
    perform school_private.check_plan(part,items);
    return;
  end if;
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Expected exam list' using errcode='22023';
  end if;
  if jsonb_array_length(items)>2000 or octet_length(items::text)>2000000 then
    raise exception 'Exam list too long' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item)<>'object' or not (item ?& fields) or item-fields<>'{}'::jsonb
       or exists(select from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or item->>'id' !~ '^[a-f0-9]{32}$'
       or item->>'date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
       or item->>'time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or item->>'group' !~ '^[1-6][AB]?$'
       or item->>'shift' not in ('M','T','*')
       or item->>'title_es' !~ '[^[:space:]]' or length(item->>'title_es')>120
       or item->>'title_en' !~ '[^[:space:]]' or length(item->>'title_en')>120
       or length(item->>'room')>40 or length(item->>'teacher')>160 then
      raise exception 'Invalid exam' using errcode='22023';
    end if;
    perform (item->>'date')::date;
  end loop;
  if exists(select from jsonb_array_elements(items) group by value->>'id' having count(*)>1)
     or exists(select from jsonb_array_elements(items)
       group by value->>'date',value->>'time',value->>'group',value->>'shift',
         lower(btrim(value->>'title_es')) having count(*)>1) then
    raise exception 'Duplicate exam' using errcode='22023';
  end if;
end;
$$;
revoke all on function school_private.validate_section(text,jsonb) from public,anon,authenticated;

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
      perform school_private.validate_section(part,items);
      plan.draft:=items;
    else
      if plan.draft is null then
        raise exception 'No draft' using errcode='22023';
      end if;
      if action='publish' then
        perform school_private.validate_section(part,plan.draft);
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
select 'IPEM 187' as project,'exams ready' as result;
