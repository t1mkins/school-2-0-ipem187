-- IPEM 187 · 1.9.0. Run after planner.sql. Keeps existing snapshots and privileges.
begin;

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
    if jsonb_typeof(item)<>'object' or not (item ?& fields) or
       (case when part='schedule' and item->>'kind'='contraturno'
         then not (item ? 'subgroup') or (item-fields-'subgroup')<>'{}'::jsonb
         else (item-fields)<>'{}'::jsonb end)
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
        or item->>'day' !~ '^[0-4]$' or item->>'kind' not in ('lesson','break','contraturno','pe')
        or (item->>'kind'='contraturno' and (item->>'group' !~ '^[56]' or item->>'subgroup' not in ('1','2')
           or item->>'title_es' !~ '[^[:space:]]' or item->>'title_en' !~ '[^[:space:]]'))
        or (item->>'kind'='pe' and (item->>'title_es'<>'Educación Física' or item->>'title_en'<>'Physical Education'))
        or item->>'start' !~ clock_pattern or item->>'end' !~ clock_pattern
        or item->>'start'>=item->>'end' or length(item->>'room')>40 or length(item->>'teacher')>80 then
        raise exception 'Invalid period' using errcode='22023';
      end if;
    end if;
  end loop;
  if exists(select from jsonb_array_elements(items) group by value->>'id' having count(*)>1) then
    raise exception 'Duplicate ID' using errcode='22023';
  end if;
  if part='schedule' then
    -- One stable bilingual name per subgroup. A class has only one pair, even
    -- if either subject meets on several different days or at different times.
    if exists (
      select from jsonb_array_elements(items) r
      where r->>'kind'='contraturno'
      group by r->>'group',r->>'shift',r->>'subgroup'
      having count(distinct (r->>'title_es',r->>'title_en'))>1
    ) or exists (
      select from jsonb_array_elements(items) r
      where r->>'kind'='contraturno'
      group by r->>'group',r->>'shift'
      having count(distinct lower(btrim(r->>'title_es')))<>count(distinct r->>'subgroup')
          or count(distinct lower(btrim(r->>'title_en')))<>count(distinct r->>'subgroup')
    ) then
      raise exception 'Inconsistent subject names' using errcode='22023';
    end if;
    -- Check both student timetables independently. Whole-class periods
    -- (including PE and breaks) occupy BOTH streams, even outside the shift.
    if exists (
      select from (
        select r->>'start' as begins, max(r->>'end') over (
          partition by r->>'group',r->>'shift',r->>'day',g.num
          order by r->>'start',r->>'id' rows between unbounded preceding and 1 preceding
        ) as previous_end
        from jsonb_array_elements(items) r cross join (values ('1'),('2')) g(num)
        where r->>'kind'<>'contraturno' or r->>'subgroup'=g.num
      ) as slots where begins<previous_end
    ) then
      raise exception 'Overlapping periods' using errcode='23P01';
    end if;
  end if;
end;
$$;
revoke all on function school_private.check_plan(text,jsonb) from public,anon,authenticated;

-- An administrator may save one group while building the other in the draft.
-- Guard the final write without changing the privileged publication RPC.
create or replace function school_private.require_contraturno_pair()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.section='schedule' and new.published is distinct from old.published and exists (
    select from jsonb_array_elements(new.published) r
    where r->>'kind'='contraturno'
    group by r->>'group',r->>'shift'
    having count(distinct r->>'subgroup')<>2
  ) then
    raise exception 'Incomplete Contraturno pair' using errcode='P1871';
  end if;
  return new;
end;
$$;
revoke all on function school_private.require_contraturno_pair() from public,anon,authenticated;
create or replace trigger require_contraturno_pair before update of published on school_private.planner
  for each row execute function school_private.require_contraturno_pair();
notify pgrst,'reload schema';
commit;
select 'IPEM 187' as project,'contraturno ready' as result;
