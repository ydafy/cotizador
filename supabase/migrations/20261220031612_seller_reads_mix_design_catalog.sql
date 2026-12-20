SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.mix_design_catalog()
  RETURNS TABLE (
    id                    uuid,
    company_id            uuid,
    name                  text,
    strength_kg_cm2       text,
    slump_cm              text,
    max_aggregate_size_mm text
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select
    m.id,
    m.company_id,
    m.name,
    m.strength_kg_cm2::text,
    m.slump_cm::text,
    m.max_aggregate_size_mm::text
  from public.mix_designs m
  where m.archived_at is null
    and m.company_id in (
      select private.company_ids_with_role(array['owner', 'seller']::public.company_role[])
    )
  order by m.name, m.id
$function$;

REVOKE ALL ON FUNCTION "public"."mix_design_catalog"() FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."mix_design_catalog"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."mix_design_catalog"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."mix_design_catalog"() TO "postgres";
