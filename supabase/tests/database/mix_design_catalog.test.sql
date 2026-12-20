-- public.mix_design_catalog() per role (issue #17, the seller's question from #19). A
-- seller quotes from the catalog: the id, name, f'c, slump and maximum aggregate size of
-- each mix design of their company that is not archived. Never its lines, materials,
-- prices, costs or archived mix designs, and the seller still writes nothing. An owner
-- reads the same catalog and keeps reading and writing the tables as before. A user of
-- another company, a user with no company, a user with an unclaimed invitation, a removed
-- seller, anon and service_role get nothing from company A. A removed seller who joins
-- company B reads only company B's catalog.
begin;
select plan(43);

-- Fixtures, as in mix_designs.test.sql: `ca…`/`cb…` are companies A and B, `0a…` users
-- of company A, `0b…` of company B, and `0c…` a user with no company. `a1…`/`b1…` are
-- materials and `a2…`/`b2…` mix designs of companies A and B. Numbers in the fixtures
-- are examples, not partner data.
insert into public.companies (id, name) values
  ('ca000000-0000-4000-8000-000000000000', 'Concretos A'),
  ('cb000000-0000-4000-8000-000000000000', 'Concretos B');

insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550100001', now()),
  ('0a000000-0000-4000-8000-000000000002', '5215550100002', now()),
  ('0a000000-0000-4000-8000-000000000003', '5215550100003', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550100004', now()),
  ('0b000000-0000-4000-8000-000000000002', '5215550100005', now()),
  ('0c000000-0000-4000-8000-000000000001', '5215550100006', now()),
  ('0c000000-0000-4000-8000-000000000002', '5215550100007', now());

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
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550100003',
    'Vendedora A que se va',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  ),
  ('cb000000-0000-4000-8000-000000000000', '+5215550100004', 'Dueño B', 'owner', null),
  (
    'cb000000-0000-4000-8000-000000000000',
    '+5215550100005',
    'Vendedor B',
    'seller',
    '0b000000-0000-4000-8000-000000000001'
  ),
  -- Never claimed: `0c…2` signs in but has no membership.
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550100007',
    'Invitado A',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  );

set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;

-- Owner A removes the departing seller.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.memberships set status = 'removed'
where user_id = '0a000000-0000-4000-8000-000000000003';
reset role;

-- Company A has two mix designs in use, one archived, a material, its price and a line;
-- company B has one mix design in use and one archived. Inserted as `postgres` with fixed ids. The slump of
-- 12.50 keeps its trailing zero, so the catalog proves it returns the stored text.
insert into public.materials (id, company_id, name, kind, quantity_unit, density_kg_per_m3) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg', 3150);
insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from, created_by) values
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 350000, 't', '2026-01-01', '0a000000-0000-4000-8000-000000000001');
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 12.50, 19, null),
  ('a2000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000000', 'Bombeable de ejemplo', 300, 14, 9.5, null),
  ('a2000000-0000-4000-8000-000000000003', 'ca000000-0000-4000-8000-000000000000', 'Archivada de ejemplo', 200, 10, 19, '2026-01-02 03:04:05+00');
insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3) values
  ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 320);
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at) values
  ('b2000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000000', 'Mezcla de B', 200, 12, 19, null),
  ('b2000000-0000-4000-8000-000000000002', 'cb000000-0000-4000-8000-000000000000', 'Archivada de B', 200, 12, 19, '2026-01-02 03:04:05+00');

-- The function, its columns as the client sees them, and who may call it.
select is(
  pg_get_function_result(to_regprocedure('public.mix_design_catalog()')),
  'TABLE(id uuid, company_id uuid, name text, strength_kg_cm2 text, slump_cm text, max_aggregate_size_mm text)',
  'the catalog returns the id, company, name, and f''c, slump and aggregate size as exact text'
);
select is(
  (select provolatile from pg_proc where oid = to_regprocedure('public.mix_design_catalog()')),
  's',
  'the catalog is stable, so it only reads'
);
select ok(
  (select prosecdef from pg_proc where oid = to_regprocedure('public.mix_design_catalog()')),
  'the catalog is security definer, so it reads mix_designs past the owner-only policies'
);
select is(
  (select proconfig from pg_proc where oid = to_regprocedure('public.mix_design_catalog()')),
  array['search_path=""'],
  'the catalog runs with an empty search_path and no other setting'
);
select ok(
  has_function_privilege('authenticated', 'public.mix_design_catalog()', 'execute'),
  'authenticated calls the catalog'
);
select ok(
  not has_function_privilege('anon', 'public.mix_design_catalog()', 'execute'),
  'anon cannot call the catalog'
);
select ok(
  not has_function_privilege('service_role', 'public.mix_design_catalog()', 'execute'),
  'service_role cannot call the catalog'
);
select is(
  (
    select count(*)::int
    from pg_proc p,
      aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    where p.oid = 'public.mix_design_catalog()'::regprocedure
      and acl.grantee = 0
  ),
  0,
  'PUBLIC cannot call the catalog'
);

-- The tables beneath stay as they were: the seller gets no new grant or policy.
select policies_are('public', 'mix_designs', array[
  'owners_insert_mix_designs',
  'owners_select_mix_designs',
  'owners_update_mix_designs'
], 'mix_designs keeps only the owner policies');

-- Seller of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select * from public.mix_design_catalog()',
  $$ values
    ('a2000000-0000-4000-8000-000000000002'::uuid, 'ca000000-0000-4000-8000-000000000000'::uuid,
     'Bombeable de ejemplo', '300', '14', '9.5'),
    ('a2000000-0000-4000-8000-000000000001'::uuid, 'ca000000-0000-4000-8000-000000000000'::uuid,
     'Mezcla de ejemplo', '250', '12.50', '19') $$,
  'a seller reads the mix designs in use of their company, by name, with exactly those columns'
);

-- A table of the caller's named like the real one, first in their search_path, changes
-- nothing: the catalog pins its own search_path.
create temp table mix_designs (
  id uuid, company_id uuid, name text, strength_kg_cm2 bigint, slump_cm numeric,
  max_aggregate_size_mm numeric, archived_at timestamptz
);
insert into mix_designs values (
  'a2000000-0000-4000-8000-0000000000ff', 'ca000000-0000-4000-8000-000000000000',
  'Falsa', 1, 1, 1, null
);
set local search_path = pg_temp, public, extensions;
select results_eq(
  'select id from public.mix_design_catalog()',
  array['a2000000-0000-4000-8000-000000000002'::uuid, 'a2000000-0000-4000-8000-000000000001'::uuid],
  'a table of the caller''s named mix_designs, first in their search_path, does not change the catalog'
);
reset search_path;
drop table pg_temp.mix_designs;

select throws_ok(
  $$ select * from public.mix_design_catalog('cb000000-0000-4000-8000-000000000000'::uuid) $$,
  '42883',
  null,
  'the catalog takes no argument, so nobody asks it for another company'
);
select is_empty(
  $$ select 1 from public.mix_design_catalog() where id = 'a2000000-0000-4000-8000-000000000003' $$,
  'a seller never sees an archived mix design'
);
select is_empty(
  'select * from public.mix_designs',
  'a seller still reads no row of mix_designs, so no other column such as archived_at or created_at'
);
select is_empty(
  'select archived_at from public.mix_designs',
  'a seller reads no archive time'
);
select is_empty(
  'select * from public.mix_design_lines',
  'a seller reads no mix design line'
);
select is_empty(
  'select * from public.materials',
  'a seller reads no material'
);
select is_empty(
  'select * from public.material_prices',
  'a seller reads no material price'
);
select is_empty(
  'select * from public.current_material_prices',
  'a seller reads no current material price'
);
select throws_ok(
  $$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm)
     values ('ca000000-0000-4000-8000-000000000000', 'Del vendedor', 250, 10, 19) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a seller cannot add a mix design'
);
select is_empty(
  $$ update public.mix_designs set name = 'Del vendedor', archived_at = null returning id $$,
  'a seller edits, archives and restores no mix design'
);
select throws_ok(
  $$ delete from public.mix_designs $$,
  '42501', 'permission denied for table mix_designs',
  'a seller cannot delete a mix design'
);
select is_empty(
  $$ update public.mix_design_lines set quantity_per_m3 = 1 returning id $$,
  'a seller edits no mix design line'
);

-- Owner of company A: the same catalog, and the tables as before.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_design_catalog()',
  array['a2000000-0000-4000-8000-000000000002'::uuid, 'a2000000-0000-4000-8000-000000000001'::uuid],
  'an owner reads the same catalog'
);
select results_eq(
  'select id, archived_at from public.mix_designs order by name',
  $$ values
    ('a2000000-0000-4000-8000-000000000003'::uuid, '2026-01-02 03:04:05+00'::timestamptz),
    ('a2000000-0000-4000-8000-000000000002'::uuid, null),
    ('a2000000-0000-4000-8000-000000000001'::uuid, null) $$,
  'an owner still reads every mix design of their company, archived ones too'
);
select results_eq(
  'select mix_design_id from public.mix_design_lines',
  array['a2000000-0000-4000-8000-000000000001'::uuid],
  'an owner still reads the mix design lines'
);
select results_eq(
  $$ update public.mix_designs set archived_at = now()
     where id = 'a2000000-0000-4000-8000-000000000002' returning id $$,
  array['a2000000-0000-4000-8000-000000000002'::uuid],
  'an owner still archives a mix design'
);
select results_eq(
  'select id from public.mix_design_catalog()',
  array['a2000000-0000-4000-8000-000000000001'::uuid],
  'an archived mix design leaves the catalog at once'
);

-- Seller of company A again, after the archive.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_design_catalog()',
  array['a2000000-0000-4000-8000-000000000001'::uuid],
  'a seller no longer sees a mix design the owner archived'
);

-- A removed seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';

select is_empty(
  'select * from public.mix_design_catalog()',
  'a removed seller reads no mix design'
);

-- The removed seller later joins company B as a seller.
reset role;
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values (
  'cb000000-0000-4000-8000-000000000000',
  '+5215550100003',
  'Vendedora que llega a B',
  'seller',
  '0b000000-0000-4000-8000-000000000001'
);
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;

select results_eq(
  'select id from public.mix_design_catalog()',
  array['b2000000-0000-4000-8000-000000000001'::uuid],
  'a seller removed from company A who joins company B reads only company B''s catalog'
);

-- Owner and seller of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_design_catalog()',
  array['b2000000-0000-4000-8000-000000000001'::uuid],
  'an owner of another company reads only their own catalog'
);

set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select id from public.mix_design_catalog()',
  array['b2000000-0000-4000-8000-000000000001'::uuid],
  'a seller of another company reads only their own catalog'
);
select is_empty(
  $$ select 1 from public.mix_design_catalog() where id = 'b2000000-0000-4000-8000-000000000002' $$,
  'a seller of another company never sees their own company''s archived mix design'
);
select is_empty(
  $$ select * from public.mix_designs where company_id = 'ca000000-0000-4000-8000-000000000000' $$,
  'a seller of another company reads none of company A''s mix designs'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select * from public.mix_design_catalog()',
  'a user without a membership reads no mix design'
);

-- A user with a pending invitation to company A who never claimed it.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select * from public.mix_design_catalog()',
  'a user with an unclaimed invitation reads no mix design'
);

-- A token without a user.
set local request.jwt.claims to '{"role": "authenticated"}';

select is_empty(
  'select * from public.mix_design_catalog()',
  'a token without a user reads no mix design'
);

-- Anonymous.
reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select * from public.mix_design_catalog()',
  '42501', 'permission denied for function mix_design_catalog',
  'anon cannot read the catalog'
);

-- The service role: no script needs the catalog.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select * from public.mix_design_catalog()',
  '42501', 'permission denied for function mix_design_catalog',
  'service_role cannot read the catalog'
);

-- Nothing the seller or another company did changed company A's mix designs.
reset role;
select results_eq(
  $$ select name, archived_at is not null from public.mix_designs
     where company_id = 'ca000000-0000-4000-8000-000000000000' order by name $$,
  $$ values ('Archivada de ejemplo', true), ('Bombeable de ejemplo', true), ('Mezcla de ejemplo', false) $$,
  'only company A''s owner changed company A''s mix designs'
);
select results_eq(
  'select quantity_per_m3 from public.mix_design_lines',
  array[320::numeric],
  'nobody but the owner changed a mix design line'
);
select is(
  (
    select status::text from public.memberships
    where user_id = '0a000000-0000-4000-8000-000000000003'
      and company_id = 'ca000000-0000-4000-8000-000000000000'
  ),
  'removed',
  'the departing seller is removed'
);

select * from finish();
rollback;
