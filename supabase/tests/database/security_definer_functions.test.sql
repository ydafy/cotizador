-- Guard: a SECURITY DEFINER function in schema public runs with its owner's rights and
-- skips RLS, so no caller reaches one by accident. The guard reports such a function
-- when:
-- - `anon` or PUBLIC can execute it and the anon allowlist does not name it;
-- - `authenticated` can execute it and neither allowlist names it. The defaults in
--   supabase/schemas/00_defaults.sql keep execute for `authenticated`, so every new
--   SECURITY DEFINER function lands here until it is allowlisted or revoked.
begin;
select plan(4);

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
as $$ select array[]::text[] $$;

create function pg_temp.definer_functions_outside_allowlists()
returns setof text
language sql
stable
as $$
  select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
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
  'no SECURITY DEFINER function in public is executable by anon, PUBLIC or authenticated outside the allowlists'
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

-- `authenticated` can execute it through the default privileges; no grant needed.
create function public.guard_probe_definer_for_authenticated()
returns int
language sql
security definer
set search_path = ''
as $$ select 1 $$;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array[
    'public.guard_probe_definer_for_anon()',
    'public.guard_probe_definer_for_authenticated()'
  ],
  'the guard reports a SECURITY DEFINER function executable by authenticated'
);

create or replace function pg_temp.authenticated_allowlist()
returns text[]
language sql
immutable
as $$ select array['public.guard_probe_definer_for_authenticated()'] $$;

select is(
  array(select * from pg_temp.definer_functions_outside_allowlists()),
  array['public.guard_probe_definer_for_anon()'],
  'the guard passes a SECURITY DEFINER function the authenticated allowlist names'
);

select * from finish();
rollback;
