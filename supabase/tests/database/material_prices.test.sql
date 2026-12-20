-- public.material_prices and public.current_material_prices per role
-- (odd/tasks/costs-mix-designs.md, S2 and S4). Only an owner of the company reads a
-- material's prices and adds one. Nobody edits or deletes a price: a change is a new
-- row. The current price is the row with the latest effective date that is not in the
-- future.
begin;
select plan(46);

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

-- Company A's cement has a past, a current and a future price; its water has only a
-- future price. Company B's cement has one current price. `current_date` follows the
-- session time zone, so the test fixes it.
set local timezone to 'UTC';
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, bag_kg, valid_from) values
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 100001, 't', null, current_date - 30),
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 100002, 'bag', 50, current_date),
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 100003, 't', null, current_date + 1),
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000002', 100004, 'm3', null, current_date + 1);
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from) values
  ('cb000000-0000-4000-8000-000000000000', 'b1000000-0000-4000-8000-000000000001', 200001, 'kg', current_date);
reset role;

-- Grants and policies.
select table_privs_are('public', 'material_prices', 'anon', array[]::text[],
  'anon has no privilege on material_prices');
select table_privs_are('public', 'material_prices', 'authenticated', array['SELECT'],
  'authenticated selects material prices and inserts only through column grants');
select is(
  array(select * from pg_temp.column_privileges('public.material_prices', 'authenticated')),
  array[
    'INSERT bag_kg',
    'INSERT company_id',
    'INSERT material_id',
    'INSERT price_before_iva_cents',
    'INSERT purchase_unit',
    'INSERT valid_from'
  ],
  'authenticated inserts a price and updates no column'
);
select table_privs_are('public', 'material_prices', 'service_role', array[]::text[],
  'service_role has no privilege on material_prices');
select is(
  array(select * from pg_temp.column_privileges('public.material_prices', 'service_role')),
  array[]::text[],
  'service_role has no column privilege on material_prices'
);
select policies_are('public', 'material_prices', array[
  'owners_insert_material_prices',
  'owners_select_material_prices'
], 'material_prices has exactly the expected policies');
select table_privs_are('public', 'current_material_prices', 'anon', array[]::text[],
  'anon has no privilege on current_material_prices');
select table_privs_are('public', 'current_material_prices', 'authenticated', array['SELECT'],
  'authenticated only selects current_material_prices');
select table_privs_are('public', 'current_material_prices', 'service_role', array[]::text[],
  'service_role has no privilege on current_material_prices');

-- Shape (S4). The owner enters a price before IVA, and the column name says so.
select has_column('public', 'material_prices', 'price_before_iva_cents',
  'a price is stored in cents before IVA');
select hasnt_column('public', 'material_prices', 'price_cents',
  'no price column leaves its IVA treatment unsaid');
select has_column('public', 'current_material_prices', 'price_before_iva_cents',
  'the current price is in cents before IVA');
select hasnt_column('public', 'current_material_prices', 'price_cents',
  'the current price view has no column that leaves its IVA treatment unsaid');
select enum_has_labels('public', 'purchase_unit', array['kg', 't', 'm3', 'l', 'bag'],
  'a price is per kg, ton, m³, liter or bag');

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select price_before_iva_cents from public.material_prices order by price_before_iva_cents',
  array[100001::bigint, 100002, 100003, 100004],
  'an owner sees every price of their company''s materials'
);
select results_eq(
  'select distinct created_by from public.material_prices',
  $$ select id from fixtures where name = 'owner_a' $$,
  'each price records the owner who entered it'
);
select results_eq(
  'select material_id, price_before_iva_cents, purchase_unit::text, bag_kg from public.current_material_prices',
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 100002::bigint, 'bag', 50::numeric) $$,
  'the current price is the latest one not in the future, and a material with only a future price has none'
);
select lives_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000002', 0, 'l', current_date - 1) $$,
  'an owner enters a price of zero, such as water from their own well'
);
select results_eq(
  $$ select material_id, price_before_iva_cents from public.current_material_prices order by price_before_iva_cents $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 0::bigint), ('a1000000-0000-4000-8000-000000000001'::uuid, 100002::bigint) $$,
  'a new price with a past date becomes the current price'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', -1, 'kg', current_date - 2) $$,
  '23514', null,
  'a price is not negative'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'bag', current_date - 2) $$,
  '23514', null,
  'a price per bag says the kg of the bag'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, bag_kg, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', 50, current_date - 2) $$,
  '23514', null,
  'only a price per bag has bag kg'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, bag_kg, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'bag', 0, current_date - 2) $$,
  '23514', null,
  'the kg of a bag is positive'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date) $$,
  '23505', null,
  'a material has one price per effective date'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'b1000000-0000-4000-8000-000000000001', 1, 'kg', current_date) $$,
  '23503', null,
  'an owner cannot price another company''s material in their company'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('cb000000-0000-4000-8000-000000000000', 'b1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 2) $$,
  '42501', 'new row violates row-level security policy for table "material_prices"',
  'an owner cannot add a price to another company'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from, created_by)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 2, '0a000000-0000-4000-8000-000000000002') $$,
  '42501', 'permission denied for table material_prices',
  'an owner cannot name someone else as the author of a price'
);
select throws_ok(
  $$ update public.material_prices set price_before_iva_cents = 1 $$,
  '42501', 'permission denied for table material_prices',
  'an owner cannot edit a price'
);
select throws_ok(
  $$ delete from public.material_prices $$,
  '42501', 'permission denied for table material_prices',
  'an owner cannot delete a price'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.material_prices',
  'a seller sees no price'
);
select is_empty(
  'select material_id from public.current_material_prices',
  'a seller sees no current price'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 3) $$,
  '42501', 'new row violates row-level security policy for table "material_prices"',
  'a seller cannot add a price'
);
select throws_ok(
  $$ update public.material_prices set price_before_iva_cents = 1 $$,
  '42501', 'permission denied for table material_prices',
  'a seller cannot edit a price'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select price_before_iva_cents from public.material_prices',
  array[200001::bigint],
  'a user of another company never sees company A''s prices'
);
select results_eq(
  'select material_id from public.current_material_prices',
  array['b1000000-0000-4000-8000-000000000001'::uuid],
  'a user of another company never sees company A''s current prices'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 3) $$,
  '42501', 'new row violates row-level security policy for table "material_prices"',
  'a user of another company cannot add a price to company A'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.material_prices',
  'a user without a membership sees no price'
);
select is_empty(
  'select material_id from public.current_material_prices',
  'a user without a membership sees no current price'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 3) $$,
  '42501', 'new row violates row-level security policy for table "material_prices"',
  'a user without a membership cannot add a price'
);

-- Anonymous.
reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.material_prices',
  '42501', 'permission denied for table material_prices',
  'anon cannot read prices'
);
select throws_ok(
  'select material_id from public.current_material_prices',
  '42501', 'permission denied for view current_material_prices',
  'anon cannot read current prices'
);
select throws_ok(
  $$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from)
     values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', current_date - 3) $$,
  '42501', 'permission denied for table material_prices',
  'anon cannot add a price'
);

-- The service role: no script needs prices.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select id from public.material_prices',
  '42501', 'permission denied for table material_prices',
  'service_role cannot read prices'
);
select throws_ok(
  'select material_id from public.current_material_prices',
  '42501', 'permission denied for view current_material_prices',
  'service_role cannot read current prices'
);

-- History is appended (S4): an update or a delete is refused, also for the table owner.
-- A superuser can still bypass the trigger by disabling it or using replica mode.
reset role;

select throws_ok(
  $$ update public.material_prices set price_before_iva_cents = 1 $$,
  'P0001', 'material prices are append-only',
  'nobody edits a price, not even postgres'
);
select throws_ok(
  $$ delete from public.material_prices $$,
  'P0001', 'material prices are append-only',
  'nobody deletes a price, not even postgres'
);

select * from finish();
rollback;
