-- Proves the defaults in supabase/schemas/00_defaults.sql: a function that
-- `postgres` creates in public is not executable by PUBLIC or `anon` until it is
-- granted, and `authenticated` and `service_role` keep their execute default.
begin;
select plan(4);

set local role postgres;

create function public.privileges_probe()
returns int
language sql
as $$ select 1 $$;

reset role;

select is(
  (
    select count(*)::int
    from pg_proc p,
      aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    where p.oid = 'public.privileges_probe()'::regprocedure
      and acl.grantee = 0
  ),
  0,
  'PUBLIC cannot execute a new function in public'
);

select ok(
  not has_function_privilege('anon', 'public.privileges_probe()', 'execute'),
  'anon cannot execute a new function in public'
);

select ok(
  has_function_privilege('authenticated', 'public.privileges_probe()', 'execute'),
  'authenticated keeps execute on a new function in public'
);

select ok(
  has_function_privilege('service_role', 'public.privileges_probe()', 'execute'),
  'service_role keeps execute on a new function in public'
);

select * from finish();
rollback;
