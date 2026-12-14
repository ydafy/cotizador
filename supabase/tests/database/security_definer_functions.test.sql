-- Guard: no SECURITY DEFINER function in schema public is executable by `anon` or
-- PUBLIC unless the allowlist below names it. Such a function runs with its owner's
-- rights and skips RLS, so an anonymous caller must never reach one by accident.
begin;
select plan(2);

-- Each entry is the function's schema, name and argument types, for example
-- 'public.app_minimum_version()' or 'public.quote_total(quote_id uuid)', with a comment that says why anonymous callers need it.
create function pg_temp.anon_allowlist()
returns text[]
language sql
immutable
as $$ select array[]::text[] $$;

create function pg_temp.definer_functions_open_to_anon()
returns setof text
language sql
stable
as $$
  select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and (
      has_function_privilege('anon', p.oid, 'execute')
      or exists (
        select 1
        from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
        where acl.grantee = 0
          and acl.privilege_type = 'EXECUTE'
      )
    )
    and format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      <> all (pg_temp.anon_allowlist())
  order by 1
$$;

select is_empty(
  'select * from pg_temp.definer_functions_open_to_anon()',
  'no SECURITY DEFINER function in public is executable by anon or PUBLIC outside the allowlist'
);

-- The guard itself: a SECURITY DEFINER function granted to anon is reported.
-- Rolled back below.
create function public.guard_probe_definer()
returns int
language sql
security definer
set search_path = ''
as $$ select 1 $$;

grant execute on function public.guard_probe_definer() to anon;

select is(
  array(select * from pg_temp.definer_functions_open_to_anon()),
  array['public.guard_probe_definer()'],
  'the guard reports a SECURITY DEFINER function executable by anon'
);

select * from finish();
rollback;
