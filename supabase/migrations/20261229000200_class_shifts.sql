-- IPEM 187 1.99.6. Install after 1.99.5. No data rewrite.
-- Only the existing, admin-only settings writer changes.
begin;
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
  -- Optional settings allow old clients and pre-upgrade drafts to keep working.
  if action<>'read' then
    if s.revision is distinct from expected or c.revision is distinct from contact_expected then
      raise exception 'Settings changed' using errcode='P0001';
    end if;
    if action<>'discard' then
      if doc is null or jsonb_typeof(doc)<>'object' or not (doc ?& (keys||contacts))
        or doc-(keys||contacts)-array['sections','holiday','single_years','class_shifts']<>'{}' or jsonb_typeof(doc->'sections') is distinct from 'object'
        or not ((doc->'sections') ?& flags) or (doc->'sections')-flags<>'{}'
        or doc->>'mode' not in ('prototype','maintenance','public') then
        raise exception 'Invalid settings' using errcode='22023';
      end if;
      if doc ? 'holiday' or doc ? 'single_years' then
        -- Each digit appears at most once, in school-year order. A is always available.
        if jsonb_typeof(doc->'holiday') is distinct from 'boolean'
          or jsonb_typeof(doc->'single_years') is distinct from 'string'
          or doc->>'single_years' !~ '^1?2?3?4?5?6?$' then
          raise exception 'Invalid academic options' using errcode='22023';
        end if;
      else
        doc:=doc || jsonb_build_object(
          'holiday',coalesce(s.draft->'holiday',active->'holiday','false'::jsonb),
          'single_years',coalesce(s.draft->'single_years',active->'single_years','""'::jsonb));
      end if;
      -- Omitted by older clients. An empty object explicitly restores both shifts.
      if not (doc ? 'class_shifts') then
        doc:=doc || jsonb_build_object('class_shifts',
          coalesce(s.draft->'class_shifts',active->'class_shifts','{}'::jsonb));
      end if;
      if jsonb_typeof(doc->'class_shifts') is distinct from 'object' then
        raise exception 'Invalid class shifts' using errcode='22023';
      end if;
      if exists (select 1 from jsonb_each(doc->'class_shifts') as entry(id,turn)
                 where id !~ '^[1-6][AB]$' or turn not in ('"M"'::jsonb,'"T"'::jsonb)) then
        raise exception 'Invalid class shift' using errcode='22023';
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
  return jsonb_build_object('academicOptions',true,'classShifts',true,'live',active,'draft',coalesce(s.draft,active),'history',s.history,
    'revision',s.revision,'contactRevision',c.revision,'hasDraft',s.draft is not null);
end $$;
revoke all on function school_private.manage_school_settings(text,integer,integer,jsonb) from public,anon,authenticated;
grant execute on function school_private.manage_school_settings(text,integer,integer,jsonb) to authenticated;
commit;
select 'IPEM 187' as project, 'class shifts ready' as result;
