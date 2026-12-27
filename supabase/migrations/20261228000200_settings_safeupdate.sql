-- IPEM 187 1.97.1 -> 1.97.2. Keep the current mode, drafts and access rules.
do $fix$
declare
  target regprocedure := 'school_private.manage_school_settings(text,integer,integer,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(target);
  old_tail text := 'history=next_history returning * into s;';
  new_tail text := 'history=next_history where singleton is true returning * into strict s;';
begin
  if strpos(definition, new_tail) > 0 then
    return;
  end if;
  if strpos(definition, 'update school_private.site_settings set revision=revision+1,') = 0
     or array_length(string_to_array(definition, old_tail), 1) is distinct from 2 then
    raise exception 'Expected IPEM 187 settings version 1.97.1. No changes made.';
  end if;
  execute replace(definition, old_tail, new_tail);
  if strpos(pg_get_functiondef(target), new_tail) = 0 then
    raise exception 'Settings update could not be verified';
  end if;
end
$fix$;
select 'IPEM 187' as project, 'settings fixed' as result;
