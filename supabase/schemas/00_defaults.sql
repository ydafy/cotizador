-- supabase/schemas/ declares the database as it should be: the source of truth for
-- the schema. Edit these files, then run `supabase db schema declarative sync` to
-- write the migration that moves the database there
-- (https://supabase.com/docs/guides/local-development/declarative-database-schemas).
-- Never edit a migration that has been applied; CI applies migrations to the remote
-- projects.
--
-- This file holds only project-wide defaults. Every table, with its RLS policies, its
-- grants and its pgTAP test per role, arrives with the feature that needs it.

-- Nothing that `postgres` creates in public is reachable through the Data API until a
-- migration grants it. Each table, view, sequence and function grants exactly the
-- privileges each role (`anon`, `authenticated`, `service_role`) needs, next to its RLS
-- policies, so a new object is never readable, writable or callable by accident.
--
-- The remote projects are created with "Default privileges for new entities" off, and
-- `api.auto_expose_new_tables = false` in supabase/config.jsonc matches it on the local
-- stack. Both are partial: they leave some privileges, such as truncate, references,
-- trigger and maintain on new tables. These statements revoke every default privilege, and every project gets them
-- from the migrations, whatever its dashboard says.
--
-- PostgreSQL grants execute on functions to PUBLIC through its global default, which a
-- per-schema `in schema public` revoke cannot remove, so that statement is global.
-- Supabase grants the Data API roles everything in public through per-schema defaults,
-- which the other statements remove.
-- supabase/tests/database/function_privileges.test.sql and
-- supabase/tests/database/relation_privileges.test.sql prove them.
alter default privileges for role postgres revoke execute on functions from public;

alter default privileges for role postgres in schema public
revoke execute on functions from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
revoke all on sequences from anon, authenticated, service_role;
