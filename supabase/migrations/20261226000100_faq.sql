-- IPEM 187 · 1.93. Requires the planner, Contraturno and exams migrations.
-- The existing admin-only RPC locks each section before checking its revision.
begin;
alter table school_private.planner drop constraint if exists planner_section_check;
alter table school_private.planner add constraint planner_section_check
  check (section in ('calendar','schedule','exams','faq'));

-- Preserve the 1.91 validator and its permissions on the first installation.
do $install$
begin
  if to_regprocedure('school_private.validate_section_191(text,jsonb)') is null then
    alter function school_private.validate_section(text,jsonb) rename to validate_section_191;
  end if;
end;
$install$;

create or replace function school_private.validate_section(part text, items jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb;
  fields constant text[] := array['id','category','title_es','title_en','detail_es','detail_en'];
begin
  if part <> 'faq' then
    perform school_private.validate_section_191(part,items);
    return;
  end if;
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Expected FAQ list' using errcode='22023';
  end if;
  if jsonb_array_length(items)>100 then
    raise exception 'Too many questions' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item)<>'object' or not (item ?& fields) or item-fields<>'{}'::jsonb
       or item->>'id' !~ '^[a-f0-9]{32}$'
       or item->>'category' not in ('schedule','exams','portal','school')
       or exists(select from jsonb_each(item) where jsonb_typeof(value)<>'string')
       or exists(select from jsonb_each_text(item) where value !~ '[^[:space:]]'
         or length(value) > case when key like 'detail%' then 1500 else 180 end) then
      raise exception 'Invalid FAQ entry' using errcode='22023';
    end if;
  end loop;
  if exists(select from jsonb_array_elements(items) group by value->>'id' having count(*)>1)
     or exists(select from jsonb_array_elements(items) group by lower(btrim(value->>'title_es')) having count(*)>1)
     or exists(select from jsonb_array_elements(items) group by lower(btrim(value->>'title_en')) having count(*)>1) then
    raise exception 'Duplicate question' using errcode='22023';
  end if;
end;
$$;
revoke all on function school_private.validate_section(text,jsonb) from public,anon,authenticated;

-- The examples are a private draft. Never overwrite an edited or discarded draft.
do $seed$
declare
  examples jsonb := $items$[
  {
    "id": "00000000000000000000000000000001",
    "category": "schedule",
    "title_es": "¿Cómo guardo mi curso?",
    "title_en": "How do I save my class?",
    "detail_es": "En Inicio, tocá Mi curso. Elegí el año, la división y el turno. Si te aparecen dos materias de Contraturno, seleccioná la tuya. Guardá la selección en este dispositivo.",
    "detail_en": "On the home page, tap My class. Choose your year, division and shift. If two opposite-shift subjects appear, select yours. Save your choice on this device."
  },
  {
    "id": "00000000000000000000000000000002",
    "category": "schedule",
    "title_es": "¿Dónde veo Educación Física?",
    "title_en": "Where can I find PE?",
    "detail_es": "En Horarios, seleccioná tu curso y el turno habitual. Revisá la semana completa. Educación Física puede tener un horario distinto al del resto de las materias.",
    "detail_en": "In Timetable, choose your class and usual shift. Check the full week. PE may take place outside your regular hours."
  },
  {
    "id": "00000000000000000000000000000003",
    "category": "exams",
    "title_es": "¿Cuándo rindo mi examen?",
    "title_en": "When is my exam?",
    "detail_es": "Abrí Exámenes y buscá la materia. En Próximas vas a ver las fechas publicadas y la hora de Córdoba. Si guardaste tu curso, también podés consultar las mesas de otros cursos quitando el filtro.",
    "detail_en": "Open Exams and search for your subject. Upcoming lists published dates and times in Córdoba. Clear the class filter to see exams for other classes."
  },
  {
    "id": "00000000000000000000000000000004",
    "category": "exams",
    "title_es": "¿Cómo sé en qué aula rindo?",
    "title_en": "How do I find my exam room?",
    "detail_es": "El aula aparece en la ficha del examen cuando la escuela la informa. Si el dato falta, consultá a la escuela antes de ir.",
    "detail_en": "The exam entry shows the room when the school provides it. If it is missing, check with the school before you go."
  },
  {
    "id": "00000000000000000000000000000005",
    "category": "portal",
    "title_es": "¿Necesito una cuenta?",
    "title_en": "Do I need an account?",
    "detail_es": "No. Las familias y los estudiantes pueden consultar el portal sin registrarse. El ingreso con cuenta es para el personal.",
    "detail_en": "No. Students and families can browse without signing up. Sign-in is for staff."
  },
  {
    "id": "00000000000000000000000000000006",
    "category": "portal",
    "title_es": "¿Qué puedo consultar sin internet?",
    "title_en": "What can I check offline?",
    "detail_es": "En la aplicación podés ver la última copia guardada de horarios, exámenes, calendario y preguntas frecuentes. Volvé a conectarte para ver cambios, noticias y avisos.",
    "detail_en": "The app can show the last saved timetable, exam dates, calendar and FAQ. Reconnect for updates, news and notices."
  }
]$items$::jsonb;
begin
  perform school_private.validate_section('faq',examples);
  insert into school_private.planner(section,draft) values ('faq',examples)
    on conflict (section) do nothing;
end;
$seed$;
commit;
select 'IPEM 187' as project, 'faq ready' as result;
