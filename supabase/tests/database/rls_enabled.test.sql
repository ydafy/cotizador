-- Guard: every table in schema public has row level security enabled. A table
-- without RLS is readable and writable by every role the Data API exposes. The
-- table's own test per role (owner, seller, another company, anonymous) proves its
-- policies; this guard only catches a table that has none at all.
begin;
select plan(2);

create function pg_temp.public_tables_without_rls()
returns setof text
language sql
stable
as $$
  select format('%I.%I', n.nspname, c.relname)
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity
  order by 1
$$;

select is_empty(
  'select * from pg_temp.public_tables_without_rls()',
  'every table in public has RLS enabled'
);

-- The guard itself: a table created without RLS is reported. Rolled back below.
create table public.guard_probe_without_rls (id int);

select is(
  array(select * from pg_temp.public_tables_without_rls()),
  array['public.guard_probe_without_rls'],
  'the guard reports a table without RLS'
);

select * from finish();
rollback;
