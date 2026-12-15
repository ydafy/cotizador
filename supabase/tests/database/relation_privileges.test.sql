-- Guard: a table, view or sequence that `postgres` creates in a schema the Data API
-- exposes grants nothing to `anon`, `authenticated` or `service_role` until a migration
-- grants it. The remote projects are created that way, and supabase/schemas/00_defaults.sql
-- revokes the Supabase defaults so the local stack and every remote project behave the
-- same. A migration that creates a relation grants each role exactly what it needs, next
-- to its RLS policies (docs/conventions.md, "Database access").
begin;
select plan(2);

-- The schemas the Data API exposes (`api.schemas` in supabase/config.jsonc) except
-- the ones Supabase owns (`graphql_public`). Each guard file defines this list because
-- pgTAP runs every file in its own transaction; scripts/ci/guarded-schemas.test.ts
-- fails when a copy differs from config.jsonc.
create function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public'] $$;

-- One probe of each kind per guarded schema, created by `postgres` as a migration does,
-- so the default privileges for `postgres` apply. All of it is rolled back below.
set local role postgres;

do $$
declare
  schema_name text;
begin
  foreach schema_name in array pg_temp.guarded_schemas() loop
    execute format('create table %I.privileges_probe_table (id int)', schema_name);
    execute format(
      'create view %I.privileges_probe_view with (security_invoker = true) as '
      'select 1 as id',
      schema_name
    );
    execute format('create sequence %I.privileges_probe_sequence', schema_name);
  end loop;
end
$$;

reset role;

-- Every privilege a Data API role holds on a probe, as `<role> <privilege> on <relation>`.
create function pg_temp.probe_privileges()
returns setof text
language sql
stable
as $$
  select format('%s %s on %I.%I', r.rolname, acl.privilege_type, n.nspname, c.relname)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(c.relacl) acl
  join pg_roles r on r.oid = acl.grantee
  where n.nspname = any (pg_temp.guarded_schemas())
    and c.relname like 'privileges\_probe\_%'
    and r.rolname in ('anon', 'authenticated', 'service_role')
  order by 1
$$;

select is_empty(
  'select * from pg_temp.probe_privileges()',
  'a new table, view or sequence in a guarded schema grants nothing to anon, authenticated or service_role'
);

-- The guard itself: an explicit grant is reported, so an empty result above is not an
-- empty query.
grant select on public.privileges_probe_table to authenticated;

select is(
  array(select * from pg_temp.probe_privileges()),
  array['authenticated SELECT on public.privileges_probe_table'],
  'the guard reports a privilege granted to a Data API role'
);

select * from finish();
rollback;
