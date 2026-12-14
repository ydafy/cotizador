-- Guard: no extension lives in a schema the Data API exposes. An extension creates its
-- functions with its own owner, often `supabase_admin`, so the defaults in
-- supabase/schemas/00_defaults.sql (which cover only functions `postgres` owns) do not
-- apply and `anon` can execute them. `create extension pg_trgm with schema public`, for
-- example, makes `public.similarity(text, text)` executable by `anon`. Extensions are
-- created `with schema extensions` (docs/conventions.md, "Database access").
begin;
select plan(5);

-- The schemas the Data API exposes (`api.schemas` in supabase/config.jsonc) except
-- the ones Supabase owns (`graphql_public`). Each guard file defines this list because
-- pgTAP runs every file in its own transaction; scripts/ci/guarded-schemas.test.ts
-- fails when a copy differs from config.jsonc.
create function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public'] $$;

-- Each entry is the schema and extension name, for example 'public.pg_trgm', with a
-- comment that says why it cannot move to schema extensions. A fresh
-- `supabase db reset` (CLI 3.4.0, Postgres 17) installs no extension in public, so the
-- list starts empty.
create function pg_temp.extension_allowlist()
returns text[]
language sql
immutable
as $$ select array[]::text[] $$;

create function pg_temp.extensions_in_guarded_schemas()
returns setof text
language sql
stable
as $$
  select format('%I.%I', n.nspname, e.extname)
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where n.nspname = any (pg_temp.guarded_schemas())
    and format('%I.%I', n.nspname, e.extname) <> all (pg_temp.extension_allowlist())
  order by 1
$$;

select is_empty(
  'select * from pg_temp.extensions_in_guarded_schemas()',
  'no extension lives in a schema the Data API exposes outside the allowlist'
);

-- The guard itself, each probe rolled back below.
create extension pg_trgm with schema extensions;

select is_empty(
  'select * from pg_temp.extensions_in_guarded_schemas()',
  'the guard passes an extension in schema extensions'
);

alter extension pg_trgm set schema public;

select is(
  array(select * from pg_temp.extensions_in_guarded_schemas()),
  array['public.pg_trgm'],
  'the guard reports an extension in public'
);

create or replace function pg_temp.extension_allowlist()
returns text[]
language sql
immutable
as $$ select array['public.pg_trgm'] $$;

select is_empty(
  'select * from pg_temp.extensions_in_guarded_schemas()',
  'the guard passes an extension the allowlist names'
);

create schema guard_probe_schema;
alter extension pg_trgm set schema guard_probe_schema;

create or replace function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public', 'guard_probe_schema'] $$;

select is(
  array(select * from pg_temp.extensions_in_guarded_schemas()),
  array['guard_probe_schema.pg_trgm'],
  'the guard checks every schema that guarded_schemas lists'
);

select * from finish();
rollback;
