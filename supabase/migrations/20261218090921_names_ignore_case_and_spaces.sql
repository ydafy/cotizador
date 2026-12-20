-- Names of materials and mix designs ignore case and surrounding spaces
-- (odd/tasks/costs-mix-designs.md, S11).
--
-- The CLI runs this file in one transaction, so CONCURRENTLY and NOT VALID followed by
-- VALIDATE gain nothing, and both tables are new and hold no production rows yet.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX materials_company_id_lower_name_key ON public.materials USING btree (company_id, lower(name));

-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX mix_designs_company_id_lower_name_key ON public.mix_designs USING btree (company_id, lower(name));

-- The unique indexes above are stricter than the constraints they replace: two names
-- equal exactly are also equal in lowercase, so no guarantee is lost.
-- squawk-ignore ban-drop-constraint
ALTER TABLE "public"."materials" DROP CONSTRAINT "materials_company_id_name_key";

-- squawk-ignore ban-drop-constraint
ALTER TABLE "public"."mix_designs" DROP CONSTRAINT "mix_designs_company_id_name_key";

-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "public"."materials" ADD CONSTRAINT "materials_name_trimmed" CHECK ((name = btrim(name)));

-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "public"."mix_designs" ADD CONSTRAINT "mix_designs_name_trimmed" CHECK ((name = btrim(name)));
