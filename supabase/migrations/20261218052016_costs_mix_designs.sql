SET local check_function_bodies = off;

CREATE TABLE "public"."material_prices" (
  "id"          uuid   NOT NULL DEFAULT gen_random_uuid(),
  "company_id"  uuid   NOT NULL,
  "material_id" uuid   NOT NULL,
  "price_cents" bigint NOT NULL,
  CONSTRAINT "material_prices_pkey" PRIMARY KEY (id),
  CONSTRAINT "material_prices_price_cents_check" CHECK ((price_cents >= 0))
);

ALTER TABLE "public"."material_prices"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."material_prices" FROM "anon", "service_role";

CREATE TABLE "public"."materials" (
  "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
  "company_id" uuid NOT NULL,
  "name"       text NOT NULL,
  CONSTRAINT "materials_company_id_id_key" UNIQUE (company_id, id),
  CONSTRAINT "materials_company_id_name_key" UNIQUE (company_id, name),
  CONSTRAINT "materials_name_check" CHECK ((btrim(name) <> ''::text)),
  CONSTRAINT "materials_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."materials"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."materials" FROM "anon", "service_role";

CREATE TABLE "public"."mix_design_lines" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "company_id"      uuid                     NOT NULL,
  "mix_design_id"   uuid                     NOT NULL,
  "material_id"     uuid                     NOT NULL,
  "quantity_per_m3" numeric                  NOT NULL,
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "mix_design_lines_company_id_mix_design_id_material_id_key" UNIQUE (company_id, mix_design_id, material_id),
  CONSTRAINT "mix_design_lines_pkey" PRIMARY KEY (id),
  CONSTRAINT "mix_design_lines_quantity_per_m3_check" CHECK (((quantity_per_m3 > (0)::numeric) AND (quantity_per_m3 < 'Infinity'::numeric)))
);

ALTER TABLE "public"."mix_design_lines"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."mix_design_lines" FROM "anon", "service_role";

CREATE TABLE "public"."mix_designs" (
  "id"                    uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "company_id"            uuid                     NOT NULL,
  "name"                  text                     NOT NULL,
  "strength_kg_cm2"       bigint                   NOT NULL,
  "slump_cm"              numeric                  NOT NULL,
  "max_aggregate_size_mm" numeric                  NOT NULL,
  "archived_at"           timestamp with time zone,
  "created_at"            timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "mix_designs_company_id_id_key" UNIQUE (company_id, id),
  CONSTRAINT "mix_designs_company_id_name_key" UNIQUE (company_id, name),
  CONSTRAINT "mix_designs_max_aggregate_size_mm_check" CHECK (((max_aggregate_size_mm > (0)::numeric) AND (max_aggregate_size_mm < 'Infinity'::numeric))),
  CONSTRAINT "mix_designs_name_check" CHECK ((btrim(name) <> ''::text)),
  CONSTRAINT "mix_designs_pkey" PRIMARY KEY (id),
  CONSTRAINT "mix_designs_slump_cm_check" CHECK (((slump_cm > (0)::numeric) AND (slump_cm < 'Infinity'::numeric))),
  CONSTRAINT "mix_designs_strength_kg_cm2_check" CHECK ((strength_kg_cm2 > 0))
);

ALTER TABLE "public"."mix_designs"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."mix_designs" FROM "anon", "service_role";

CREATE TYPE "public"."material_kind" AS ENUM (
  'cement',
  'aggregate',
  'water',
  'admixture',
  'fiber',
  'other'
);

ALTER TABLE "public"."materials"
  ADD COLUMN "kind" public.material_kind NOT NULL;

CREATE TYPE "public"."purchase_unit" AS ENUM (
  'kg',
  't',
  'm3',
  'l',
  'bag'
);

ALTER TABLE "public"."material_prices"
  ADD COLUMN "purchase_unit" public.purchase_unit NOT NULL;

ALTER TABLE "public"."material_prices"
  ADD COLUMN "bag_kg" numeric;

ALTER TABLE "public"."material_prices"
  ADD COLUMN "valid_from" date NOT NULL;

ALTER TABLE "public"."material_prices"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."material_prices"
  ADD COLUMN "created_by" uuid NOT NULL;

CREATE TYPE "public"."quantity_unit" AS ENUM (
  'kg',
  'l'
);

ALTER TABLE "public"."materials"
  ADD COLUMN "quantity_unit" public.quantity_unit NOT NULL;

ALTER TABLE "public"."materials"
  ADD COLUMN "density_kg_per_m3" numeric;

ALTER TABLE "public"."materials"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION private.add_mix_design_line_lock()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  perform 1
  from public.materials m
  where m.company_id = new.company_id
    and m.id = new.material_id
  for share;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.guard_material_price_change()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    return new;
  end if;
  raise exception 'material prices are append-only';
end;
$function$;

CREATE OR REPLACE FUNCTION private.guard_material_unit_change()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  if new.quantity_unit is distinct from old.quantity_unit and exists (
    select 1
    from public.mix_design_lines l
    where l.company_id = old.company_id
      and l.material_id = old.id
  ) then
    raise exception 'material_unit_in_use';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.stamp_mix_design_archive()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  if new.archived_at is null then
    return new;
  end if;
  new.archived_at := coalesce(old.archived_at, now());
  return new;
end;
$function$;

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_bag_kg_check" CHECK (((bag_kg > (0)::numeric) AND (bag_kg < 'Infinity'::numeric)));

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_valid_from_check" CHECK (isfinite(valid_from));

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_check" CHECK (((purchase_unit = 'bag'::public.purchase_unit) = (bag_kg IS NOT NULL)));

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_company_id_material_id_valid_from_key" UNIQUE (company_id, material_id, valid_from);

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);

ALTER TABLE "public"."materials"
  ADD CONSTRAINT "materials_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."material_prices"
  ADD CONSTRAINT "material_prices_company_id_material_id_fkey" FOREIGN KEY (company_id, material_id) REFERENCES public.materials(company_id, id);

ALTER TABLE "public"."materials"
  ADD CONSTRAINT "materials_density_kg_per_m3_check" CHECK (((density_kg_per_m3 > (0)::numeric) AND (density_kg_per_m3 < 'Infinity'::numeric)));

ALTER TABLE "public"."mix_design_lines"
  ADD CONSTRAINT "mix_design_lines_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."mix_design_lines"
  ADD CONSTRAINT "mix_design_lines_company_id_material_id_fkey" FOREIGN KEY (company_id, material_id) REFERENCES public.materials(company_id, id);

ALTER TABLE "public"."mix_designs"
  ADD CONSTRAINT "mix_designs_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."mix_design_lines"
  ADD CONSTRAINT "mix_design_lines_company_id_mix_design_id_fkey" FOREIGN KEY (company_id, mix_design_id) REFERENCES public.mix_designs(company_id, id);

CREATE VIEW "public"."current_material_prices" WITH (security_invoker=true) AS  SELECT DISTINCT ON (material_id) id,
    company_id,
    material_id,
    price_cents,
    purchase_unit,
    bag_kg,
    valid_from,
    created_at,
    created_by
   FROM public.material_prices p
  WHERE (valid_from <= CURRENT_DATE)
  ORDER BY material_id, valid_from DESC;

REVOKE ALL ON TABLE "public"."current_material_prices" FROM "anon", "service_role";

CREATE INDEX mix_design_lines_company_id_material_id_idx ON public.mix_design_lines USING btree (company_id, material_id);

CREATE TRIGGER material_prices_guard_change
  BEFORE INSERT OR DELETE OR UPDATE ON public.material_prices
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_material_price_change();

CREATE TRIGGER material_prices_refuse_truncate
  BEFORE TRUNCATE ON public.material_prices
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.guard_material_price_change();

CREATE TRIGGER materials_guard_unit_change
  BEFORE UPDATE ON public.materials
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_material_unit_change();

CREATE TRIGGER mix_design_lines_lock_material
  BEFORE INSERT ON public.mix_design_lines
  FOR EACH ROW
  EXECUTE FUNCTION private.add_mix_design_line_lock();

CREATE TRIGGER mix_designs_stamp_archive
  BEFORE UPDATE ON public.mix_designs
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_mix_design_archive();

CREATE POLICY "owners_insert_material_prices" ON "public"."material_prices"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (created_by = ( SELECT auth.uid() AS uid))));

CREATE POLICY "owners_select_material_prices" ON "public"."material_prices"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_insert_materials" ON "public"."materials"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_select_materials" ON "public"."materials"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_update_materials" ON "public"."materials"
  FOR UPDATE
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)))
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_delete_mix_design_lines" ON "public"."mix_design_lines"
  FOR DELETE
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_insert_mix_design_lines" ON "public"."mix_design_lines"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_select_mix_design_lines" ON "public"."mix_design_lines"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_update_mix_design_lines" ON "public"."mix_design_lines"
  FOR UPDATE
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)))
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_insert_mix_designs" ON "public"."mix_designs"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_select_mix_designs" ON "public"."mix_designs"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "owners_update_mix_designs" ON "public"."mix_designs"
  FOR UPDATE
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)))
  WITH CHECK ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

REVOKE ALL ON FUNCTION "private"."add_mix_design_line_lock"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."add_mix_design_line_lock"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."add_mix_design_line_lock"() TO "postgres";

REVOKE ALL ON FUNCTION "private"."guard_material_price_change"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."guard_material_price_change"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."guard_material_price_change"() TO "postgres";

REVOKE ALL ON FUNCTION "private"."guard_material_unit_change"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."guard_material_unit_change"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."guard_material_unit_change"() TO "postgres";

REVOKE ALL ON FUNCTION "private"."stamp_mix_design_archive"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."stamp_mix_design_archive"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."stamp_mix_design_archive"() TO "postgres";

REVOKE ALL ON TABLE "public"."material_prices" FROM "authenticated";

REVOKE ALL ("bag_kg") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("bag_kg") ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ("company_id") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("company_id") ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ("material_id") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("material_id") ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ("price_cents") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("price_cents") ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ("purchase_unit") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("purchase_unit") ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ("valid_from") ON TABLE "public"."material_prices" FROM "authenticated";

GRANT INSERT ("valid_from") ON TABLE "public"."material_prices" TO "authenticated";

GRANT SELECT ON TABLE "public"."material_prices" TO "authenticated";

REVOKE ALL ON TABLE "public"."materials" FROM "authenticated";

REVOKE ALL ("company_id") ON TABLE "public"."materials" FROM "authenticated";

GRANT INSERT ("company_id") ON TABLE "public"."materials" TO "authenticated";

REVOKE ALL ("density_kg_per_m3") ON TABLE "public"."materials" FROM "authenticated";

GRANT INSERT ("density_kg_per_m3"), UPDATE ("density_kg_per_m3") ON TABLE "public"."materials" TO "authenticated";

REVOKE ALL ("kind") ON TABLE "public"."materials" FROM "authenticated";

GRANT INSERT ("kind"), UPDATE ("kind") ON TABLE "public"."materials" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."materials" FROM "authenticated";

GRANT INSERT ("name"), UPDATE ("name") ON TABLE "public"."materials" TO "authenticated";

REVOKE ALL ("quantity_unit") ON TABLE "public"."materials" FROM "authenticated";

GRANT INSERT ("quantity_unit"), UPDATE ("quantity_unit") ON TABLE "public"."materials" TO "authenticated";

GRANT SELECT ON TABLE "public"."materials" TO "authenticated";

REVOKE ALL ON TABLE "public"."mix_design_lines" FROM "authenticated";

REVOKE ALL ("company_id") ON TABLE "public"."mix_design_lines" FROM "authenticated";

GRANT INSERT ("company_id") ON TABLE "public"."mix_design_lines" TO "authenticated";

REVOKE ALL ("material_id") ON TABLE "public"."mix_design_lines" FROM "authenticated";

GRANT INSERT ("material_id") ON TABLE "public"."mix_design_lines" TO "authenticated";

REVOKE ALL ("mix_design_id") ON TABLE "public"."mix_design_lines" FROM "authenticated";

GRANT INSERT ("mix_design_id") ON TABLE "public"."mix_design_lines" TO "authenticated";

REVOKE ALL ("quantity_per_m3") ON TABLE "public"."mix_design_lines" FROM "authenticated";

GRANT INSERT ("quantity_per_m3"), UPDATE ("quantity_per_m3") ON TABLE "public"."mix_design_lines" TO "authenticated";

GRANT DELETE, SELECT ON TABLE "public"."mix_design_lines" TO "authenticated";

REVOKE ALL ON TABLE "public"."mix_designs" FROM "authenticated";

REVOKE ALL ("archived_at") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT UPDATE ("archived_at") ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ("company_id") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT INSERT ("company_id") ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ("max_aggregate_size_mm") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT INSERT ("max_aggregate_size_mm"), UPDATE ("max_aggregate_size_mm") ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT INSERT ("name"), UPDATE ("name") ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ("slump_cm") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT INSERT ("slump_cm"), UPDATE ("slump_cm") ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ("strength_kg_cm2") ON TABLE "public"."mix_designs" FROM "authenticated";

GRANT INSERT ("strength_kg_cm2"), UPDATE ("strength_kg_cm2") ON TABLE "public"."mix_designs" TO "authenticated";

GRANT SELECT ON TABLE "public"."mix_designs" TO "authenticated";

REVOKE ALL ON TABLE "public"."current_material_prices" FROM "authenticated";

GRANT SELECT ON TABLE "public"."current_material_prices" TO "authenticated";
