-- supabase/schemas/ declares the database as it should be: the source of truth for
-- the schema. Edit these files, then run `supabase db schema declarative sync` to
-- write the migration that moves the database there
-- (https://supabase.com/docs/guides/local-development/declarative-database-schemas).
-- Never edit a migration that has been applied; CI applies migrations to the remote
-- projects.
--
-- This file holds only project-wide defaults. Every table, with its RLS policies and
-- its pgTAP test per role, arrives with the feature that needs it.

-- A function that `postgres` creates is not executable by everyone or by `anon` by
-- default. Each function grants execute to the roles that need it, so a new SECURITY
-- DEFINER function is never callable by `anon` by accident.
-- PostgreSQL grants execute to PUBLIC through its global default, which a per-schema
-- `in schema public` revoke cannot remove, so the first statement is global. Supabase
-- grants execute to `anon` in `public` through a per-schema default, which the
-- second statement removes. `authenticated` and `service_role` keep their defaults.
-- supabase/tests/database/function_privileges.test.sql proves both.
alter default privileges for role postgres revoke execute on functions from public;

alter default privileges for role postgres in schema public revoke execute on functions from anon;
