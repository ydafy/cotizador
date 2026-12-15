-- Guard: nothing in a schema the Data API exposes bypasses row level security. The
-- Data API exposes every table, view, materialized view and foreign table in those
-- schemas, so the guard reports:
-- - a table without RLS, which every role the Data API exposes can read and write;
-- - a view without `security_invoker = true`, which runs with its owner's rights and
--   skips the RLS of the tables beneath it;
-- - a materialized view that `anon` or `authenticated` can select, because a
--   materialized view has no RLS at all;
-- - a foreign table that `anon` or `authenticated` can select, insert, update or
--   delete, because a foreign table cannot enable RLS.
-- The table's own test per role (owner, seller, another company, anonymous) proves its
-- policies; this guard only catches a relation that has none at all.
begin;
select plan(6);

-- The schemas the Data API exposes (`api.schemas` in supabase/config.jsonc) except
-- the ones Supabase owns (`graphql_public`). Each guard file defines this list because
-- pgTAP runs every file in its own transaction; scripts/ci/guarded-schemas.test.ts
-- fails when a copy differs from config.jsonc.
create function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public'] $$;

create function pg_temp.public_relations_bypassing_rls()
returns setof text
language sql
stable
as $$
  select format('%I.%I', n.nspname, c.relname)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = any (pg_temp.guarded_schemas())
    and (
      (c.relkind in ('r', 'p') and not c.relrowsecurity)
      or (
        c.relkind = 'v'
        and not coalesce(
          (
            select o.option_value::boolean
            from pg_options_to_table(c.reloptions) o
            where o.option_name = 'security_invoker'
          ),
          false
        )
      )
      or (
        c.relkind = 'm'
        and (
          has_table_privilege('anon', c.oid, 'select')
          or has_table_privilege('authenticated', c.oid, 'select')
        )
      )
      or (
        c.relkind = 'f'
        and (
          has_table_privilege('anon', c.oid, 'select, insert, update, delete')
          or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')
        )
      )
    )
  order by 1
$$;

select is_empty(
  'select * from pg_temp.public_relations_bypassing_rls()',
  'no table, view, materialized view or foreign table in a guarded schema bypasses RLS'
);

-- The guard itself, one probe per rule, each rolled back below. Each check lists
-- every probe reported so far.
create table public.guard_probe_table_without_rls (id int);

select is(
  array(select * from pg_temp.public_relations_bypassing_rls()),
  array['public.guard_probe_table_without_rls'],
  'the guard reports a table without RLS'
);

create view public.guard_probe_view_as_owner as select 1 as id;
create view public.guard_probe_view_as_invoker with (security_invoker = true) as
select 1 as id;

select is(
  array(select * from pg_temp.public_relations_bypassing_rls()),
  array['public.guard_probe_table_without_rls', 'public.guard_probe_view_as_owner'],
  'the guard reports a view without security_invoker and passes one with it'
);

create materialized view public.guard_probe_matview_open as select 1 as id;
grant select on public.guard_probe_matview_open to authenticated;
create materialized view public.guard_probe_matview_closed as select 1 as id;
revoke all on public.guard_probe_matview_closed from public, anon, authenticated;

select is(
  array(select * from pg_temp.public_relations_bypassing_rls()),
  array[
    'public.guard_probe_matview_open',
    'public.guard_probe_table_without_rls',
    'public.guard_probe_view_as_owner'
  ],
  'the guard reports a materialized view that anon or authenticated can select'
);

create extension if not exists postgres_fdw with schema extensions;
create server guard_probe_server foreign data wrapper postgres_fdw;
create foreign table public.guard_probe_foreign_open (id int) server guard_probe_server;
grant select on public.guard_probe_foreign_open to anon;
create foreign table public.guard_probe_foreign_closed (id int) server guard_probe_server;
revoke all on public.guard_probe_foreign_closed from public, anon, authenticated;

select is(
  array(select * from pg_temp.public_relations_bypassing_rls()),
  array[
    'public.guard_probe_foreign_open',
    'public.guard_probe_matview_open',
    'public.guard_probe_table_without_rls',
    'public.guard_probe_view_as_owner'
  ],
  'the guard reports a foreign table that anon or authenticated can reach'
);

create schema guard_probe_schema;
create table guard_probe_schema.guard_probe_table_without_rls (id int);

create or replace function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public', 'guard_probe_schema'] $$;

select is(
  array(select * from pg_temp.public_relations_bypassing_rls()),
  array[
    'guard_probe_schema.guard_probe_table_without_rls',
    'public.guard_probe_foreign_open',
    'public.guard_probe_matview_open',
    'public.guard_probe_table_without_rls',
    'public.guard_probe_view_as_owner'
  ],
  'the guard checks every schema that guarded_schemas lists'
);

select * from finish();
rollback;
