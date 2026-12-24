-- public.mix_designs per role (odd/tasks/costs-mix-designs.md, S2 and S5). Only an
-- owner of the company reads and writes its mix designs. The owner edits a mix design in
-- place and archives it instead of deleting it. A seller of the same company, a user of
-- another company, a user with no company, anon and service_role see and write nothing.
begin;
select plan(41);

-- Fixtures, as in companies.test.sql: `ca…`/`cb…` are companies A and B, `0a…` users
-- of company A, `0b…` of company B, and `0c…` a user with no company. The rows each
-- test needs are inserted as `postgres` with fixed ids (`a1…`/`b1…` materials and
-- `a2…`/`b2…` mix designs of companies A and B), so a role switch can name them.
-- Numbers in the fixtures are examples, not partner data.
create temp table fixtures (name text primary key, id uuid not null);
grant select on fixtures to authenticated, anon;

insert into fixtures (name, id) values
  ('company_a', 'ca000000-0000-4000-8000-000000000000'),
  ('company_b', 'cb000000-0000-4000-8000-000000000000'),
  ('owner_a', '0a000000-0000-4000-8000-000000000001'),
  ('seller_a', '0a000000-0000-4000-8000-000000000002'),
  ('owner_b', '0b000000-0000-4000-8000-000000000001'),
  ('outsider', '0c000000-0000-4000-8000-000000000001');

insert into public.companies (id, name) values
  ('ca000000-0000-4000-8000-000000000000', 'Concretos A'),
  ('cb000000-0000-4000-8000-000000000000', 'Concretos B');

insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550100001', now()),
  ('0a000000-0000-4000-8000-000000000002', '5215550100002', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550100003', now()),
  ('0c000000-0000-4000-8000-000000000001', '5215550100004', now());

insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values
  ('ca000000-0000-4000-8000-000000000000', '+5215550100001', 'Dueña A', 'owner', null),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550100002',
    'Vendedor A',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  ),
  ('cb000000-0000-4000-8000-000000000000', '+5215550100003', 'Dueño B', 'owner', null);

set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;

-- Every column privilege a role holds on a table, as `<privilege> <column>`.
create function pg_temp.column_privileges(relation regclass, role_name text)
returns setof text
language sql
stable
as $$
  select acl.privilege_type || ' ' || a.attname
  from pg_attribute a
  cross join lateral aclexplode(a.attacl) acl
  join pg_roles r on r.oid = acl.grantee
  where a.attrelid = relation
    and r.rolname = role_name
  order by (acl.privilege_type || ' ' || a.attname) collate "C"
$$;

-- Company A has two materials and a mix design; company B has one of each.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.materials (id, company_id, name, kind, quantity_unit, density_kg_per_m3) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg', 3150),
  ('a1000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000000', 'Agua de ejemplo', 'water', 'l', null);
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 10, 19);
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.materials (id, company_id, name, kind, quantity_unit) values
  ('b1000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000000', 'Cemento de B', 'cement', 'kg');
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values
  ('b2000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000000', 'Mezcla de B', 200, 12, 19);
reset role;

-- Grants and policies.
select table_privs_are('public', 'mix_designs', 'anon', array[]::text[],
  'anon has no privilege on mix_designs');
select table_privs_are('public', 'mix_designs', 'authenticated', array['SELECT'],
  'authenticated selects mix designs and writes only through column grants');
select is(
  array(select * from pg_temp.column_privileges('public.mix_designs', 'authenticated')),
  array[
    'INSERT company_id',
    'INSERT max_aggregate_size_mm',
    'INSERT name',
    'INSERT slump_cm',
    'INSERT strength_kg_cm2',
    'UPDATE archived_at',
    'UPDATE max_aggregate_size_mm',
    'UPDATE name',
    'UPDATE slump_cm',
    'UPDATE strength_kg_cm2'
  ],
  'authenticated inserts a mix design and updates its header and archive only'
);
select table_privs_are('public', 'mix_designs', 'service_role', array[]::text[],
  'service_role has no privilege on mix_designs');
select is(
  array(select * from pg_temp.column_privileges('public.mix_designs', 'service_role')),
  array[]::text[],
  'service_role has no column privilege on mix_designs'
);
select policies_are('public', 'mix_designs', array[
  'owners_insert_mix_designs',
  'owners_select_mix_designs',
  'owners_update_mix_designs'
], 'mix_designs has exactly the expected policies');

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_designs',
  array['a2000000-0000-4000-8000-000000000001'::uuid],
  'an owner sees only their company''s mix designs'
);
select lives_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Bombeable de ejemplo', 300, 14, 9.5) $$,
  'an owner adds a mix design'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', ' ', 250, 10, 19) $$,
  '23514', null,
  'a mix design name is not blank'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 10, 19) $$,
  '23505', null,
  'a mix design name is unique in its company'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Sin resistencia', 0, 10, 19) $$,
  '23514', null,
  'f''c is positive'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Resistencia con decimales', '250.5', 10, 19) $$,
  '22P02', null,
  'f''c is a whole number of kg/cm²'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Sin revenimiento', 250, 0, 19) $$,
  '23514', null,
  'the slump is positive'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Sin agregado', 250, 10, 0) $$,
  '23514', null,
  'the maximum aggregate size is positive'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('cb000000-0000-4000-8000-000000000000', 'Intrusa', 250, 10, 19) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'an owner cannot add a mix design to another company'
);
select results_eq(
  $$ update public.mix_designs
     set name = 'Mezcla renombrada', strength_kg_cm2 = 200, slump_cm = 12.5, max_aggregate_size_mm = 38
     where id = 'a2000000-0000-4000-8000-000000000001'
     returning name, strength_kg_cm2, slump_cm, max_aggregate_size_mm $$,
  $$ values ('Mezcla renombrada', 200::bigint, 12.5::numeric, 38::numeric) $$,
  'an owner edits a mix design in place'
);
select results_eq(
  $$ update public.mix_designs set archived_at = '2000-01-01' where id = 'a2000000-0000-4000-8000-000000000001'
     returning archived_at = now() $$,
  array[true],
  'an owner archives a mix design, and the database stamps the time'
);
-- A mix design archived at a fixed time other than now(): now() is fixed for the whole
-- transaction, so only a distinct time proves an edit keeps the archive time instead of
-- stamping it again.
reset role;
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at) values
  ('a2000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000000', 'Archivada de ejemplo', 250, 10, 19, '2026-01-02 03:04:05+00');
set local role authenticated;
select results_eq(
  $$ update public.mix_designs set name = 'Mezcla archivada', archived_at = '2000-01-01'
     where id = 'a2000000-0000-4000-8000-000000000002'
     returning archived_at $$,
  array['2026-01-02 03:04:05+00'::timestamptz],
  'editing an archived mix design keeps its archive time'
);
select results_eq(
  $$ update public.mix_designs set archived_at = null where id = 'a2000000-0000-4000-8000-000000000001'
     returning archived_at $$,
  array[null::timestamptz],
  'an owner restores an archived mix design'
);
select throws_ok(
  $$ update public.mix_designs set company_id = 'cb000000-0000-4000-8000-000000000000' where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table mix_designs',
  'an owner cannot move a mix design to another company'
);
select throws_ok(
  $$ delete from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table mix_designs',
  'an owner cannot delete a mix design: they archive it'
);
-- The revision belongs to the database (odd/tasks/mix-design-save-conflict.md, S1).
select throws_ok(
  $$ update public.mix_designs set revision = 9 where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table mix_designs',
  'an owner cannot write the revision of a mix design'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, revision)
     values ('ca000000-0000-4000-8000-000000000000', 'Con revisión', 250, 10, 19, 9) $$,
  '42501', 'permission denied for table mix_designs',
  'an owner cannot choose the revision of a new mix design'
);
select results_eq(
  $$ select name, revision from public.mix_designs order by name $$,
  $$ values ('Bombeable de ejemplo', 1::bigint), ('Mezcla archivada', 2), ('Mezcla renombrada', 2) $$,
  'a new mix design is revision 1, and one edit of its header, not its archive or restore, makes it 2'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.mix_designs',
  'a seller sees no mix design'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Del vendedor', 250, 10, 19) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a seller cannot add a mix design'
);
select is_empty(
  $$ update public.mix_designs set name = 'Del vendedor', archived_at = now() returning id $$,
  'a seller edits and archives no mix design'
);
select throws_ok(
  $$ delete from public.mix_designs $$,
  '42501', 'permission denied for table mix_designs',
  'a seller cannot delete a mix design'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_designs',
  array['b2000000-0000-4000-8000-000000000001'::uuid],
  'a user of another company never sees company A''s mix designs'
);
select lives_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('cb000000-0000-4000-8000-000000000000', 'Bombeable de ejemplo', 250, 10, 19) $$,
  'another company uses a name company A already has'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Intrusa', 250, 10, 19) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a user of another company cannot add a mix design to company A'
);
select is_empty(
  $$ update public.mix_designs set name = 'Robada' where company_id = 'ca000000-0000-4000-8000-000000000000' returning id $$,
  'a user of another company edits none of company A''s mix designs'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.mix_designs',
  'a user without a membership sees no mix design'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Intrusa', 250, 10, 19) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a user without a membership cannot add a mix design'
);
select is_empty(
  $$ update public.mix_designs set name = 'Robada' returning id $$,
  'a user without a membership edits no mix design'
);

reset role;
select results_eq(
  $$ select name, revision from public.mix_designs where company_id = 'ca000000-0000-4000-8000-000000000000' order by name $$,
  $$ values ('Bombeable de ejemplo', 1::bigint), ('Mezcla archivada', 2), ('Mezcla renombrada', 2) $$,
  'the refused callers raised no revision'
);
select results_eq(
  $$ select name, archived_at from public.mix_designs where company_id = 'ca000000-0000-4000-8000-000000000000' order by name $$,
  $$ values ('Bombeable de ejemplo', null::timestamptz),
            ('Mezcla archivada', '2026-01-02 03:04:05+00'),
            ('Mezcla renombrada', null) $$,
  'only company A''s owner changed company A''s mix designs'
);

-- Anonymous.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.mix_designs',
  '42501', 'permission denied for table mix_designs',
  'anon cannot read mix designs'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Anónima', 250, 10, 19) $$,
  '42501', 'permission denied for table mix_designs',
  'anon cannot add a mix design'
);

-- The service role: no script needs mix designs.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select id from public.mix_designs',
  '42501', 'permission denied for table mix_designs',
  'service_role cannot read mix designs'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Servicio', 250, 10, 19) $$,
  '42501', 'permission denied for table mix_designs',
  'service_role cannot add a mix design'
);

reset role;
select * from finish();
rollback;
