-- Proves the defaults in supabase/schemas/00_defaults.sql: a function that
-- `postgres` creates in public is not executable by PUBLIC, `anon`, `authenticated`
-- or `service_role` until a migration grants it, as on the remote projects.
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
  not has_function_privilege('authenticated', 'public.privileges_probe()', 'execute'),
  'authenticated cannot execute a new function in public'
);

select ok(
  not has_function_privilege('service_role', 'public.privileges_probe()', 'execute'),
  'service_role cannot execute a new function in public'
);

select * from finish();
rollback;
