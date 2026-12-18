-- public.mix_design_lines per role (odd/tasks/costs-mix-designs.md, S2 and S5). Only an
-- owner of the company reads and writes the lines of its mix designs: one line per
-- material, with an exact positive quantity per m³ in the material's unit. A line's mix
-- design and material belong to the line's company. The owner edits lines in place,
-- deletes them, and duplicates a mix design with inserts. A seller of the same company, a
-- user of another company, a user with no company, anon and service_role see and write
-- nothing.
begin;
select plan(36);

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

-- Company A's mix design has a cement line; company B's has one too.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 300);
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
values ('cb000000-0000-4000-8000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 280);
reset role;

-- Grants and policies.
select table_privs_are('public', 'mix_design_lines', 'anon', array[]::text[],
  'anon has no privilege on mix_design_lines');
select table_privs_are('public', 'mix_design_lines', 'authenticated', array['DELETE', 'SELECT'],
  'authenticated selects and deletes lines and writes the rest only through column grants');
select is(
  array(select * from pg_temp.column_privileges('public.mix_design_lines', 'authenticated')),
  array[
    'INSERT company_id',
    'INSERT material_id',
    'INSERT mix_design_id',
    'INSERT quantity_per_m3',
    'UPDATE quantity_per_m3'
  ],
  'authenticated inserts a line and updates only its quantity'
);
select table_privs_are('public', 'mix_design_lines', 'service_role', array[]::text[],
  'service_role has no privilege on mix_design_lines');
select is(
  array(select * from pg_temp.column_privileges('public.mix_design_lines', 'service_role')),
  array[]::text[],
  'service_role has no column privilege on mix_design_lines'
);
select policies_are('public', 'mix_design_lines', array[
  'owners_delete_mix_design_lines',
  'owners_insert_mix_design_lines',
  'owners_select_mix_design_lines',
  'owners_update_mix_design_lines'
], 'mix_design_lines has exactly the expected policies');

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select material_id from public.mix_design_lines',
  array['a1000000-0000-4000-8000-000000000001'::uuid],
  'an owner sees only their company''s lines'
);
select lives_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 180.25) $$,
  'an owner adds a line with an exact quantity'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 1) $$,
  '23505', null,
  'a mix design has one line per material'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     select 'ca000000-0000-4000-8000-000000000000', id, 'a1000000-0000-4000-8000-000000000001', 0 from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'a quantity is positive'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 300) $$,
  '23503', null,
  'a line never uses another company''s material'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 300) $$,
  '23503', null,
  'a line never goes in another company''s mix design'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('cb000000-0000-4000-8000-000000000000', 'b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 300) $$,
  '42501', 'new row violates row-level security policy for table "mix_design_lines"',
  'an owner cannot add a line to another company'
);
select results_eq(
  $$ update public.mix_design_lines set quantity_per_m3 = 310.5
     where material_id = 'a1000000-0000-4000-8000-000000000001' returning quantity_per_m3 $$,
  array[310.5::numeric],
  'an owner edits the quantity of a line in place'
);
select throws_ok(
  $$ update public.mix_design_lines set material_id = 'a1000000-0000-4000-8000-000000000002' where material_id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table mix_design_lines',
  'an owner replaces a line''s material by deleting the line and adding another'
);
select results_eq(
  $$ delete from public.mix_design_lines where material_id = 'a1000000-0000-4000-8000-000000000002' returning material_id $$,
  array['a1000000-0000-4000-8000-000000000002'::uuid],
  'an owner deletes a line'
);

-- Duplicating a mix design is two inserts: the header with a new name, then its lines.
insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
select company_id, 'Copia de ejemplo', strength_kg_cm2, slump_cm, max_aggregate_size_mm
from public.mix_designs
where id = 'a2000000-0000-4000-8000-000000000001';

select lives_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     select l.company_id, copy.id, l.material_id, l.quantity_per_m3
     from public.mix_design_lines l
     cross join public.mix_designs copy
     where l.mix_design_id = 'a2000000-0000-4000-8000-000000000001'
       and copy.name = 'Copia de ejemplo' $$,
  'an owner copies the lines of a mix design to its duplicate'
);
select results_eq(
  $$ select l.material_id, l.quantity_per_m3
     from public.mix_design_lines l
     join public.mix_designs m on m.id = l.mix_design_id
     where m.name = 'Copia de ejemplo' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 310.5::numeric) $$,
  'the duplicate has the same lines as the original'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.mix_design_lines',
  'a seller sees no line'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 300) $$,
  '42501', 'new row violates row-level security policy for table "mix_design_lines"',
  'a seller cannot add a line'
);
select is_empty(
  $$ update public.mix_design_lines set quantity_per_m3 = 1 returning id $$,
  'a seller edits no line'
);
select is_empty(
  $$ delete from public.mix_design_lines returning id $$,
  'a seller deletes no line'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select material_id from public.mix_design_lines',
  array['b1000000-0000-4000-8000-000000000001'::uuid],
  'a user of another company never sees company A''s lines'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 300) $$,
  '42501', 'new row violates row-level security policy for table "mix_design_lines"',
  'a user of another company cannot add a line to company A'
);
select is_empty(
  $$ update public.mix_design_lines set quantity_per_m3 = 1 where company_id = 'ca000000-0000-4000-8000-000000000000' returning id $$,
  'a user of another company edits none of company A''s lines'
);
select is_empty(
  $$ delete from public.mix_design_lines where company_id = 'ca000000-0000-4000-8000-000000000000' returning id $$,
  'a user of another company deletes none of company A''s lines'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.mix_design_lines',
  'a user without a membership sees no line'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 300) $$,
  '42501', 'new row violates row-level security policy for table "mix_design_lines"',
  'a user without a membership cannot add a line'
);
select is_empty(
  $$ update public.mix_design_lines set quantity_per_m3 = 1 returning id $$,
  'a user without a membership edits no line'
);
select is_empty(
  $$ delete from public.mix_design_lines returning id $$,
  'a user without a membership deletes no line'
);

reset role;
select results_eq(
  $$ select quantity_per_m3 from public.mix_design_lines where company_id = 'ca000000-0000-4000-8000-000000000000' $$,
  array[310.5::numeric, 310.5],
  'only company A''s owner changed company A''s lines'
);

-- Anonymous.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.mix_design_lines',
  '42501', 'permission denied for table mix_design_lines',
  'anon cannot read lines'
);
select throws_ok(
  $$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3)
     values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 300) $$,
  '42501', 'permission denied for table mix_design_lines',
  'anon cannot add a line'
);
select throws_ok(
  $$ delete from public.mix_design_lines $$,
  '42501', 'permission denied for table mix_design_lines',
  'anon cannot delete a line'
);

-- The service role: no script needs lines.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select id from public.mix_design_lines',
  '42501', 'permission denied for table mix_design_lines',
  'service_role cannot read lines'
);
select throws_ok(
  $$ delete from public.mix_design_lines $$,
  '42501', 'permission denied for table mix_design_lines',
  'service_role cannot delete a line'
);

reset role;
select * from finish();
rollback;
