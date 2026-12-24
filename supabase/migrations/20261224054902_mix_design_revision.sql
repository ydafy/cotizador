-- A mix design counts its saves, and save_mix_design() refuses an edit that started from
-- another revision (odd/tasks/mix-design-save-conflict.md, S1 to S3).
--
-- The column has a constant default, so Postgres adds it without rewriting the table, and
-- every stored mix design becomes revision 1. The new parameter needs a new signature:
-- the old function is dropped in the same transaction, so there is never none nor two,
-- and an app that sends the seven old arguments reaches the new one through the default.
SET local check_function_bodies = off;

-- Its replacement below takes the calls of the released apps, so the drop breaks none.
-- squawk-ignore ban-drop-function
DROP FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb);

ALTER TABLE "public"."mix_designs"
  ADD COLUMN "revision" bigint NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION private.raise_mix_design_revision()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  new.revision := old.revision + 1;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_mix_design (
  company_id            uuid,
  mix_design_id         uuid,
  name                  text,
  strength_kg_cm2       bigint,
  slump_cm              numeric,
  max_aggregate_size_mm numeric,
  lines                 jsonb,
  expected_revision     bigint  DEFAULT NULL::bigint
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  saved_id uuid;
begin
  if jsonb_typeof(save_mix_design.lines) is distinct from 'array'
    or jsonb_array_length(save_mix_design.lines) = 0 then
    raise exception using errcode = '22023', message = 'mix_design_lines_empty';
  end if;

  if jsonb_array_length(save_mix_design.lines) > 50 then
    raise exception using errcode = '22023', message = 'mix_design_lines_too_many';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(save_mix_design.lines) line
    where jsonb_typeof(line) <> 'object'
      or jsonb_typeof(line -> 'material_id') is distinct from 'string'
      or jsonb_typeof(line -> 'quantity_per_m3') is distinct from 'string'
      or jsonb_typeof(line -> 'quantity_unit') is distinct from 'string'
  ) then
    raise exception using errcode = '22023', message = 'mix_design_line_invalid';
  end if;

  if (
    select count(*) <> count(distinct (line ->> 'material_id')::uuid)
    from jsonb_array_elements(save_mix_design.lines) line
  ) then
    raise exception using errcode = '22023', message = 'mix_design_duplicate_material';
  end if;

  -- Locked in id order, so two saves of the same materials never deadlock. A material
  -- the caller cannot see locks nothing here and fails on the line's foreign key below.
  perform 1
  from public.materials m
  where m.company_id = save_mix_design.company_id
    and m.id in (
      select (line ->> 'material_id')::uuid
      from jsonb_array_elements(save_mix_design.lines) line
    )
  order by m.id
  for share;

  if exists (
    select 1
    from jsonb_array_elements(save_mix_design.lines) line
    join public.materials m
      on m.company_id = save_mix_design.company_id
      and m.id = (line ->> 'material_id')::uuid
    where m.quantity_unit::text <> line ->> 'quantity_unit'
  ) then
    raise exception using errcode = '22023', message = 'mix_design_line_unit_mismatch';
  end if;

  if save_mix_design.mix_design_id is null then
    insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
    values (
      save_mix_design.company_id,
      save_mix_design.name,
      save_mix_design.strength_kg_cm2,
      save_mix_design.slump_cm,
      save_mix_design.max_aggregate_size_mm
    )
    returning id into saved_id;
  else
    update public.mix_designs m
    set
      name = save_mix_design.name,
      strength_kg_cm2 = save_mix_design.strength_kg_cm2,
      slump_cm = save_mix_design.slump_cm,
      max_aggregate_size_mm = save_mix_design.max_aggregate_size_mm
    where m.company_id = save_mix_design.company_id
      and m.id = save_mix_design.mix_design_id
      and (
        save_mix_design.expected_revision is null
        or m.revision = save_mix_design.expected_revision
      )
    returning m.id into saved_id;

    if saved_id is null then
      -- Read through the caller's RLS, so only who can see the mix design learns that it
      -- changed.
      if save_mix_design.expected_revision is not null and exists (
        select 1
        from public.mix_designs m
        where m.company_id = save_mix_design.company_id
          and m.id = save_mix_design.mix_design_id
      ) then
        raise exception using errcode = 'P0001', message = 'mix_design_changed';
      end if;
      raise exception using errcode = 'P0002', message = 'mix_design_not_found';
    end if;

    delete from public.mix_design_lines l
    where l.company_id = save_mix_design.company_id
      and l.mix_design_id = saved_id
      and not exists (
        select 1
        from jsonb_array_elements(save_mix_design.lines) line
        where (line ->> 'material_id')::uuid = l.material_id
      );
  end if;

  insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
  select
    save_mix_design.company_id,
    saved_id,
    (line ->> 'material_id')::uuid,
    (line ->> 'quantity_per_m3')::numeric
  from jsonb_array_elements(save_mix_design.lines) line
  -- Named, because the column names are also parameters of this function.
  on conflict on constraint mix_design_lines_company_id_mix_design_id_material_id_key
  do update set quantity_per_m3 = excluded.quantity_per_m3;

  return saved_id;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint) FROM PUBLIC, "anon", "service_role";

CREATE TRIGGER mix_designs_raise_revision
  BEFORE UPDATE OF name, strength_kg_cm2, slump_cm, max_aggregate_size_mm ON public.mix_designs
  FOR EACH ROW
  EXECUTE FUNCTION private.raise_mix_design_revision();

REVOKE ALL ON FUNCTION "private"."raise_mix_design_revision"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."raise_mix_design_revision"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."raise_mix_design_revision"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint) TO "postgres";
