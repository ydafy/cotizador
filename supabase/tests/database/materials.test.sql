-- public.materials per role (odd/tasks/costs-mix-designs.md, S2 and S3). Only an
-- owner of the company reads and writes its materials. A seller of the same company, a
-- user of another company, a user with no company, anon and service_role see and write
-- nothing. Nobody deletes a material, and its unit stays once a mix design uses it.
begin;
select plan(37);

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
select table_privs_are('public', 'materials', 'anon', array[]::text[],
  'anon has no privilege on materials');
select table_privs_are('public', 'materials', 'authenticated', array['SELECT'],
  'authenticated selects materials and writes only through column grants');
select is(
  array(select * from pg_temp.column_privileges('public.materials', 'authenticated')),
  array[
    'INSERT company_id',
    'INSERT density_kg_per_m3',
    'INSERT kind',
    'INSERT name',
    'INSERT quantity_unit',
    'UPDATE density_kg_per_m3',
    'UPDATE kind',
    'UPDATE name',
    'UPDATE quantity_unit'
  ],
  'authenticated inserts a material and updates its name, kind, unit and density only'
);
select table_privs_are('public', 'materials', 'service_role', array[]::text[],
  'service_role has no privilege on materials');
select is(
  array(select * from pg_temp.column_privileges('public.materials', 'service_role')),
  array[]::text[],
  'service_role has no column privilege on materials'
);
select policies_are('public', 'materials', array[
  'owners_insert_materials',
  'owners_select_materials',
  'owners_update_materials'
], 'materials has exactly the expected policies');

-- Shape (S3).
select enum_has_labels('public', 'material_kind',
  array['cement', 'aggregate', 'water', 'admixture', 'fiber', 'other'],
  'a material kind is cement, aggregate, water, admixture, fiber or other');
select enum_has_labels('public', 'quantity_unit', array['kg', 'l'],
  'a material takes its mix quantities in kg or liters');

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.materials order by id',
  array['a1000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000002'::uuid],
  'an owner sees only their company''s materials'
);
select lives_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit, density_kg_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'Grava de ejemplo', 'aggregate', 'kg', 1500.5) $$,
  'an owner adds a material with a density'
);
select lives_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Aditivo de ejemplo', 'admixture', 'l') $$,
  'an owner adds a material without a density'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', '  ', 'other', 'kg') $$,
  '23514', null,
  'a material name is not blank'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg') $$,
  '23505', null,
  'a material name is unique in its company'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit, density_kg_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'Densidad cero', 'other', 'kg', 0) $$,
  '23514', null,
  'a density is positive'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('cb000000-0000-4000-8000-000000000000', 'Intruso', 'other', 'kg') $$,
  '42501', 'new row violates row-level security policy for table "materials"',
  'an owner cannot add a material to another company'
);
select results_eq(
  $$ update public.materials
     set name = 'Cemento renombrado', kind = 'other', density_kg_per_m3 = 3100
     where id = 'a1000000-0000-4000-8000-000000000001'
     returning name, kind::text, density_kg_per_m3 $$,
  $$ values ('Cemento renombrado', 'other', 3100::numeric) $$,
  'an owner edits the name, kind and density of a material'
);
select results_eq(
  $$ update public.materials set quantity_unit = 'l' where id = 'a1000000-0000-4000-8000-000000000001'
     returning quantity_unit::text $$,
  array['l'],
  'an owner changes the unit of a material that no mix design uses'
);
select throws_ok(
  $$ update public.materials set company_id = 'cb000000-0000-4000-8000-000000000000' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table materials',
  'an owner cannot move a material to another company'
);
select throws_ok(
  $$ delete from public.materials where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table materials',
  'an owner cannot delete a material'
);

-- Once a mix design line uses a material, its unit stays: the line's quantity is in it.
insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 180);

select throws_ok(
  $$ update public.materials set quantity_unit = 'kg' where id = 'a1000000-0000-4000-8000-000000000002' $$,
  'P0001', 'material_unit_in_use',
  'an owner cannot change the unit of a material a mix design uses'
);
select lives_ok(
  $$ update public.materials set name = 'Agua renombrada', quantity_unit = 'l' where id = 'a1000000-0000-4000-8000-000000000002' $$,
  'an owner still edits a material a mix design uses when its unit stays'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.materials',
  'a seller sees no material'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Del vendedor', 'other', 'kg') $$,
  '42501', 'new row violates row-level security policy for table "materials"',
  'a seller cannot add a material'
);
select is_empty(
  $$ update public.materials set name = 'Del vendedor' returning id $$,
  'a seller edits no material'
);
select throws_ok(
  $$ delete from public.materials $$,
  '42501', 'permission denied for table materials',
  'a seller cannot delete a material'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.materials',
  array['b1000000-0000-4000-8000-000000000001'::uuid],
  'a user of another company never sees company A''s materials'
);
select lives_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('cb000000-0000-4000-8000-000000000000', 'Grava de ejemplo', 'aggregate', 'kg') $$,
  'another company uses a name company A already has'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Intruso', 'other', 'kg') $$,
  '42501', 'new row violates row-level security policy for table "materials"',
  'a user of another company cannot add a material to company A'
);
select is_empty(
  $$ update public.materials set name = 'Robado' where company_id = 'ca000000-0000-4000-8000-000000000000' returning id $$,
  'a user of another company edits none of company A''s materials'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.materials',
  'a user without a membership sees no material'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Intruso', 'other', 'kg') $$,
  '42501', 'new row violates row-level security policy for table "materials"',
  'a user without a membership cannot add a material'
);
select is_empty(
  $$ update public.materials set name = 'Robado' returning id $$,
  'a user without a membership edits no material'
);

reset role;
select results_eq(
  $$ select name from public.materials where company_id = 'ca000000-0000-4000-8000-000000000000' order by name $$,
  array['Aditivo de ejemplo', 'Agua renombrada', 'Cemento renombrado', 'Grava de ejemplo'],
  'only company A''s owner changed company A''s materials'
);

-- Anonymous.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.materials',
  '42501', 'permission denied for table materials',
  'anon cannot read materials'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Anónimo', 'other', 'kg') $$,
  '42501', 'permission denied for table materials',
  'anon cannot add a material'
);

-- The service role: no script needs materials.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select id from public.materials',
  '42501', 'permission denied for table materials',
  'service_role cannot read materials'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', 'Servicio', 'other', 'kg') $$,
  '42501', 'permission denied for table materials',
  'service_role cannot add a material'
);

reset role;
select * from finish();
rollback;
