-- Guard: a SECURITY DEFINER function in a schema the Data API exposes runs with its
-- owner's rights and skips RLS, so no caller reaches one by accident. The guard reports
-- such a function when:
-- - `anon` or PUBLIC can execute it and the anon allowlist does not name it;
-- - `authenticated` can execute it and neither allowlist names it. The defaults in
--   supabase/schemas/00_defaults.sql grant no role execute, so a function lands here
--   once a migration grants it and before it is allowlisted.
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

-- Each entry is the function's schema, name and argument types, for example
-- 'public.app_minimum_version()' or 'public.quote_total(quote_id uuid)', with a
-- comment that says why anonymous callers need it. An entry returns no company data,
-- so the authenticated rule below does not apply to it.
create function pg_temp.anon_allowlist()
returns text[]
language sql
immutable
as $$ select array[]::text[] $$;

-- Same format as the anon allowlist. RLS does not protect these functions, so each
-- entry checks `company_id` itself (the caller's company, never one the caller passes
-- in) and has a comment that names its pgTAP test, which calls it as a user of
-- another company and gets nothing back.
create function pg_temp.authenticated_allowlist()
returns text[]
language sql
immutable
as $$
  select array[
    -- Takes no argument: the company comes from the newest pending invitation for the
    -- caller's own confirmed phone. supabase/tests/database/memberships.test.sql calls
    -- it as a user without an invitation, who gets nothing from a company with pending
    -- invitations, and as a user of another company, who gets only their own membership.
    'public.claim_invitation()',
    -- Takes no argument: the companies come from the caller's active owner or seller
    -- memberships. supabase/tests/database/mix_design_catalog.test.sql calls it as an
    -- owner and a seller of another company, a removed seller and a user without a
    -- membership, who get nothing from company A.
    'public.mix_design_catalog()'
  ]
$$;

create function pg_temp.definer_functions_outside_allowlists()
returns setof text
language sql
stable
as $$
  select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = any (pg_temp.guarded_schemas())
    and p.prosecdef
    and format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      <> all (pg_temp.anon_allowlist())
    and (
      has_function_privilege('anon', p.oid, 'execute')
      or exists (
        select 1
        from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
        where acl.grantee = 0
          and acl.privilege_type = 'EXECUTE'
      )
      or (
        has_function_privilege('authenticated', p.oid, 'execute')
        and format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
          <> all (pg_temp.authenticated_allowlist())
      )
    )
  order by 1
$$;

select is_empty(
  'select * from pg_temp.definer_functions_outside_allowlists()',
  'no SECURITY DEFINER function in a guarded schema is executable by anon, PUBLIC or authenticated outside the allowlists'
);

-- The guard itself, each probe rolled back below. Each check lists every probe
-- reported so far.
create function public.guard_probe_definer_for_anon()
returns int
language sql
security definer
set search_path = ''
as $$ select 1 $$;

grant execute on function public.guard_probe_definer_for_anon() to anon;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array['public.guard_probe_definer_for_anon()'],
  'the guard reports a SECURITY DEFINER function executable by anon'
);

create function public.guard_probe_definer_for_authenticated()
returns int
language sql
security definer
set search_path = ''
as $$ select 1 $$;
grant execute on function public.guard_probe_definer_for_authenticated() to authenticated;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array[
    'public.guard_probe_definer_for_anon()',
    'public.guard_probe_definer_for_authenticated()'
  ],
  'the guard reports a SECURITY DEFINER function executable by authenticated'
);

-- The real entries above plus the probe, so the real functions stay allowlisted.
create or replace function pg_temp.authenticated_allowlist()
returns text[]
language sql
immutable
as $$
  select array[
    'public.claim_invitation()',
    'public.mix_design_catalog()',
    'public.guard_probe_definer_for_authenticated()'
  ]
$$;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array['public.guard_probe_definer_for_anon()'],
  'the guard passes a SECURITY DEFINER function the authenticated allowlist names'
);

create schema guard_probe_schema;
create function guard_probe_schema.guard_probe_definer_for_anon()
returns int
language sql
security definer
set search_path = ''
as $$ select 1 $$;

grant execute on function guard_probe_schema.guard_probe_definer_for_anon() to anon;

create or replace function pg_temp.guarded_schemas()
returns text[]
language sql
immutable
as $$ select array['public', 'guard_probe_schema'] $$;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array[
    'guard_probe_schema.guard_probe_definer_for_anon()',
    'public.guard_probe_definer_for_anon()'
  ],
  'the guard checks every schema that guarded_schemas lists'
);

select * from finish();
rollback;
