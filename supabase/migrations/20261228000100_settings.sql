-- IPEM 187 · 1.97.1 · Apply after 1.96 (profiles, FAQ, school pages).
begin;
do $$ begin
  if to_regclass('school_private.activity') is null
     or not exists(select from school_private.planner where section='faq')
     or not exists(select from school_private.school_pages where page_name='contact')
  then raise exception 'Install school pages, FAQ and profiles first'; end if;
end $$;

create table if not exists school_private.site_settings(
  singleton boolean primary key default true check(singleton),
  revision integer not null default 0,
  published jsonb not null,
  published_at timestamptz,
  draft jsonb,
  contact_base integer,
  history jsonb not null default '[]'
);
alter table school_private.site_settings enable row level security;
revoke all on school_private.site_settings from public,anon,authenticated;
insert into school_private.site_settings(published) values
('{"short":"IPEM 187","name":"José Américo Malanca","number":"187","city":"Córdoba, Argentina",
  "profile_es":"Economía","profile_en":"Economics","logo":"","mode":"prototype",
  "message_es":"Estamos actualizando el sitio. Volvé en un rato.",
  "message_en":"We’re updating the site. Please come back soon.",
  "sections":{"schedule":true,"calendar":true,"exams":true,"news":true,"avisos":true,"about":true,"contact":true,"faq":true}}')
on conflict do nothing;

-- The public API never returns the draft, old versions or unpublished contacts.
create or replace function school_private.site_visible(part text) returns boolean
language sql stable security definer set search_path='' as $$
  select published->>'mode'<>'maintenance' and (published->'sections'->>part)::boolean
  from school_private.site_settings;
$$;
revoke all on function school_private.site_visible(text) from public,anon,authenticated;

create or replace function public.get_school_planner() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('settings',case when s.published->>'mode'='maintenance' then s.published
    else s.published-array['message_es','message_en'] end)
    || (select jsonb_object_agg(p.section,case
      when not school_private.site_visible(p.section) then '[]'::jsonb
      when s.published->>'mode'='public' then coalesce(p.published,'[]'::jsonb)
      else p.published end) from school_private.planner p)
  from school_private.site_settings s;
$$;
create or replace function public.get_school_pages() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(page_name,case when school_private.site_visible(page_name) then published end)
  from school_private.school_pages;
$$;
grant execute on function public.get_school_planner(), public.get_school_pages() to anon,authenticated;
revoke execute on function public.get_school_planner(), public.get_school_pages() from public;

-- File policies already consume active_notices(), get_school_pages() and publications.
create or replace function school_private.active_notices()
returns table(id uuid,content jsonb)
language sql stable security definer set search_path='' as $$
  select n.id,n.published from school_private.notices n
  where (select school_private.site_visible('avisos')) and n.published is not null
    and (n.published->>'starts')::date <= timezone('America/Argentina/Cordoba',now())::date
    and (n.published->>'ends' = '' or nullif(n.published->>'ends','')::date >= timezone('America/Argentina/Cordoba',now())::date)
  order by case n.published->>'priority' when 'urgent' then 1 when 'important' then 2
           when 'reminder' then 3 else 4 end, n.published->>'starts' desc,n.id;
$$;
create or replace function school_private.can_read_site_item(part text) returns boolean
language sql stable security definer set search_path='' as $$
  select school_private.site_visible(part) or
    (auth.uid() is not null and school_private.current_role_name() in ('editor','admin'));
$$;
revoke all on function school_private.can_read_site_item(text) from public;
grant execute on function school_private.can_read_site_item(text) to anon,authenticated;
alter policy read_published on public.publications using
  (archived_at is null and (case when kind='news' then (select school_private.can_read_site_item('news'))
    else (select school_private.can_read_site_item('schedule')) end));

create or replace function school_private.manage_school_settings(
  action text, expected integer, contact_expected integer, doc jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s school_private.site_settings%rowtype;
  c school_private.school_pages%rowtype;
  contacts constant text[]:=array['address','phone','email','instagram','facebook'];
  flags constant text[]:=array['schedule','calendar','exams','news','avisos','about','contact','faq'];
  keys constant text[]:=array['short','name','number','city','profile_es','profile_en','logo','mode','message_es','message_en'];
  blank constant jsonb:='{"address":"","phone":"","phone2":"","email":"","instagram":"","facebook":"","youtube":"","hours_es":"","hours_en":""}';
  k text;
  contact jsonb;
  previous jsonb;
  active jsonb;
  next_history jsonb;
begin
  if auth.uid() is null or school_private.current_role_name() is distinct from 'admin' then
    raise exception 'Administration only' using errcode='42501';
  end if;
  if action is null or action not in ('read','save','publish','discard') then
    raise exception 'Invalid action' using errcode='22023';
  end if;
  select * into strict s from school_private.site_settings for update;
  select * into strict c from school_private.school_pages where page_name='contact' for update;
  previous:=coalesce(c.published,blank);
  active:=s.published||(previous-array['phone2','youtube','hours_es','hours_en']);
  if action<>'read' then
    if s.revision is distinct from expected or c.revision is distinct from contact_expected then
      raise exception 'Settings changed' using errcode='P0001';
    end if;
    if action<>'discard' then
      if doc is null or jsonb_typeof(doc)<>'object' or not (doc ?& (keys||contacts))
        or doc-(keys||contacts)-'sections'<>'{}' or jsonb_typeof(doc->'sections') is distinct from 'object'
        or not ((doc->'sections') ?& flags) or (doc->'sections')-flags<>'{}'
        or doc->>'mode' not in ('prototype','maintenance','public') then
        raise exception 'Invalid settings' using errcode='22023';
      end if;
      foreach k in array flags loop
        if jsonb_typeof(doc->'sections'->k)<>'boolean' then
          raise exception 'Invalid visibility' using errcode='22023';
        end if;
      end loop;
      foreach k in array keys loop
        if jsonb_typeof(doc->k)<>'string' or length(doc->>k)>(case
          when k='logo' then 240000 when k='short' then 24 when k like 'message_%' then 220 else 100 end)
          or (k not in ('profile_es','profile_en','logo') and doc->>k !~ '[^[:space:]]') then
          raise exception 'Invalid identity' using errcode='22023';
        end if;
      end loop;
      if doc->>'logo'<>'' and doc->>'logo' !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$' then
        raise exception 'Invalid crest' using errcode='22023';
      end if;
      contact:=previous;
      foreach k in array contacts loop
        contact:=jsonb_set(contact,array[k],doc->k);
      end loop;
      if contact<>previous then
        if c.draft is not null or (s.contact_base is not null and c.revision<>s.contact_base) then
          raise exception 'Resolve contact changes first' using errcode='P1971';
        end if;
        perform school_private.check_school_page('contact',contact,true);
        if action='publish' then
          update school_private.school_pages set published=contact,revision=revision+1
            where page_name='contact' returning * into c;
        end if;
      end if;
    end if;
    next_history:=s.history;
    if action='publish' then
      next_history:=jsonb_build_array(jsonb_build_object('time',s.published_at,'data',active)) || s.history;
      if jsonb_array_length(next_history)>5 then next_history:=next_history-5; end if;
      active:=doc;
    end if;
    update school_private.site_settings set revision=revision+1,
      draft=case when action='save' then doc end,
      contact_base=case when action='save' and contact<>previous then c.revision end,
      published=case when action='publish' then doc-contacts else published end,
      published_at=case when action='publish' then now() else published_at end,
      history=next_history where singleton is true returning * into strict s;
    insert into school_private.activity(actor,area,operation)
      values(auth.uid(),'settings',action);
    delete from school_private.activity where id <=
      (select id from school_private.activity order by id desc offset 300 limit 1);
  end if;
  -- Unedited contact fields track Contacto, including changes during a saved draft.
  if s.draft is not null and s.contact_base is null then
    foreach k in array contacts loop
      s.draft:=jsonb_set(s.draft,array[k],active->k);
    end loop;
  end if;
  return jsonb_build_object('live',active,'draft',coalesce(s.draft,active),'history',s.history,
    'revision',s.revision,'contactRevision',c.revision,'hasDraft',s.draft is not null);
end $$;
revoke all on function school_private.manage_school_settings(text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function school_private.manage_school_settings(text,integer,integer,jsonb) to authenticated;
create or replace function public.manage_school_settings(action text,expected integer default null,
  contact_expected integer default null,doc jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
  select school_private.manage_school_settings(action,expected,contact_expected,doc);
$$;
revoke all on function public.manage_school_settings(text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function public.manage_school_settings(text,integer,integer,jsonb) to authenticated;
commit;
select 'IPEM 187' as project,'settings ready' as result;
