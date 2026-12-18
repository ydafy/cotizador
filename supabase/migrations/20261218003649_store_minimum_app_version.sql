CREATE TABLE "public"."app_versions" ();

ALTER TABLE "public"."app_versions"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."app_versions" FROM "service_role";

CREATE TYPE "public"."app_platform" AS ENUM (
  'android',
  'ios'
);

ALTER TABLE "public"."app_versions"
  ADD COLUMN "platform" public.app_platform NOT NULL;

ALTER TABLE "public"."app_versions"
  ADD COLUMN "min_version" text;

ALTER TABLE "public"."app_versions"
  ADD CONSTRAINT "app_versions_min_version_check" CHECK ((min_version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'::text));

ALTER TABLE "public"."app_versions"
  ADD CONSTRAINT "app_versions_pkey" PRIMARY KEY (platform);

CREATE POLICY "everyone_selects_app_versions" ON "public"."app_versions"
  FOR SELECT
  TO "anon", "authenticated"
  USING (true);

REVOKE ALL ON TABLE "public"."app_versions" FROM "anon";

GRANT SELECT ON TABLE "public"."app_versions" TO "anon";

REVOKE ALL ON TABLE "public"."app_versions" FROM "authenticated";

GRANT SELECT ON TABLE "public"."app_versions" TO "authenticated";

-- One row per platform with no minimum, so every version runs. A later migration
-- raises a minimum with an update (docs/go-live.md, "Raise the minimum app version").
INSERT INTO "public"."app_versions" (platform, min_version) VALUES
  ('android', NULL),
  ('ios', NULL);
