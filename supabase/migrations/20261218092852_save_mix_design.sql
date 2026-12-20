SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.save_mix_design (
  company_id            uuid,
  mix_design_id         uuid,
  name                  text,
  strength_kg_cm2       bigint,
  slump_cm              numeric,
  max_aggregate_size_mm numeric,
  lines                 jsonb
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

  if (
    select count(*) <> count(distinct (line ->> 'material_id')::uuid)
    from jsonb_array_elements(save_mix_design.lines) line
  ) then
    raise exception using errcode = '22023', message = 'mix_design_duplicate_material';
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
    returning m.id into saved_id;

    if saved_id is null then
      raise exception using errcode = 'P0002', message = 'mix_design_not_found';
    end if;

    delete from public.mix_design_lines l
    where l.company_id = save_mix_design.company_id
      and l.mix_design_id = saved_id
      and l.material_id not in (
        select (line ->> 'material_id')::uuid
        from jsonb_array_elements(save_mix_design.lines) line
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

REVOKE ALL ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb) FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_mix_design"(uuid, uuid, text, bigint, numeric, numeric, jsonb) TO "postgres";
