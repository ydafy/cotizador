-- Minimum supported mobile app version per platform (odd/tasks/min-app-version.md).
--
-- The mobile version gate reads the row for its platform at startup, before sign-in,
-- and shows the force-update screen when the installed version is below `min_version`.
-- It fails open: a failed read lets the app run.
--
-- An exception to ADR 0003: this table holds no company data and has no `company_id`.
-- The store build is the same for every company, and the gate runs before sign-in, so
-- the rows are global and anon and every signed-in user read them.
--
-- Only a migration changes a minimum, in a pull request that CI applies; nobody edits
-- the remote row by hand (docs/go-live.md, "Raise the minimum app version"). A minimum
-- never exceeds the version live in the stores, and scripts/guards/min-app-version.ts
-- fails when a migration sets one above apps/mobile/app.json. The rows are
-- configuration, kept forever: one per platform.
--
-- Tests per role: supabase/tests/database/app_versions.test.sql.

create type public.app_platform as enum ('android', 'ios');

create table public.app_versions (
  platform public.app_platform primary key,
  -- major.minor.patch without leading zeros or a pre-release tag, as the stores show
  -- it. Null means no minimum: every version runs.
  min_version text check (
    min_version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
  )
);

alter table public.app_versions enable row level security;

-- Read only, for the gate. No role writes it through the Data API.
grant select on public.app_versions to anon, authenticated;

create policy everyone_selects_app_versions
on public.app_versions
for select
to anon, authenticated
using (true);
