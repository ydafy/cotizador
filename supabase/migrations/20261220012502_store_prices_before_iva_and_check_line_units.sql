-- Material prices say they exclude IVA, and a mix design line carries the unit its
-- quantity was entered in (odd/tasks/costs-mix-designs.md, S4 and S5; CodeRabbit review
-- of 00aea5f).
--
-- The owner enters material prices before IVA (maintainer's choice "Sin IVA
-- (Recomendado)"), so material_prices.price_cents becomes price_before_iva_cents. The
-- generated diff dropped the column and added a new one, which would lose every stored
-- price, and the append-only trigger refuses the update a copy would need. Renaming keeps
-- each stored amount, zero included, along with its column grant and the view that reads
-- it; the check constraint and the view column are renamed to what the declarative
-- schema creates. The app reads neither name yet, so nothing depends on the old one.
SET local check_function_bodies = off;

-- No released client reads these names yet, so the renames break nobody.
-- squawk-ignore renaming-column
ALTER TABLE "public"."material_prices" RENAME COLUMN "price_cents" TO "price_before_iva_cents";

-- squawk-ignore renaming-object
ALTER TABLE "public"."material_prices" RENAME CONSTRAINT "material_prices_price_cents_check" TO "material_prices_price_before_iva_cents_check";

-- squawk-ignore renaming-column
ALTER VIEW "public"."current_material_prices" RENAME COLUMN "price_cents" TO "price_before_iva_cents";

-- save_mix_design() requires each quantity as a JSON string and each line's
-- quantity_unit, and refuses a unit that is not the material's current one.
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
    returning m.id into saved_id;

    if saved_id is null then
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
