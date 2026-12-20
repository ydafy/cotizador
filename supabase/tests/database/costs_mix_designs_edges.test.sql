-- Edge cases for costs and mix designs (odd/tasks/costs-mix-designs.md, S2, S4, S5,
-- S11).
begin;
select plan(30);
insert into public.companies (id, name) values
  ('ca000000-0000-4000-8000-000000000000', 'Concretos A'),
  ('cb000000-0000-4000-8000-000000000000', 'Concretos B');
insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550100001', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550200001', now());
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by) values
  ('ca000000-0000-4000-8000-000000000000', '+5215550100001', 'Dueña A', 'owner', null),
  ('cb000000-0000-4000-8000-000000000000', '+5215550200001', 'Dueño B', 'owner', null);
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
reset role;
insert into public.materials (id, company_id, name, kind, quantity_unit) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg');
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 10, 19);
insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from) values
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 100, 'kg', '2026-01-01');

set local role authenticated;
select throws_ok($$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'NaN') $$, '23514', null, 'a quantity is not NaN');
select throws_ok($$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Infinity') $$, '23514', null, 'a quantity is finite');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit, density_kg_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'Densidad NaN', 'other', 'kg', 'NaN') $$, '23514', null, 'a density is not NaN');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Revenimiento NaN', 250, 'NaN', 19) $$, '23514', null, 'a slump is not NaN');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Agregado infinito', 250, 10, 'Infinity') $$, '23514', null, 'a maximum aggregate size is finite');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, bag_kg, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'bag', 'NaN', '2026-02-01') $$, '23514', null, 'the kg of a bag is not NaN');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', '-infinity') $$, '23514', null, 'an effective date is finite (past)');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_before_iva_cents, purchase_unit, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', 'infinity') $$, '23514', null, 'an effective date is finite (future)');
reset role;
select throws_ok($$ truncate public.material_prices $$, 'P0001', 'material prices are append-only', 'nobody truncates prices, not even postgres');

-- Names ignore case and surrounding spaces (S11). The database stores a name trimmed:
-- a name with a leading or trailing space is refused, so the app sends it trimmed.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', 'cemento de ejemplo', 'cement', 'kg') $$, '23505', null, 'a material name differing only in case is refused');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', 'CEMENTO DE EJEMPLO', 'cement', 'kg') $$, '23505', null, 'a material name in capitals is refused');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', ' Cemento de ejemplo ', 'cement', 'kg') $$, '23514', null, 'a material name with surrounding spaces next to the same name is refused');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', ' Arena', 'aggregate', 'kg') $$, '23514', null, 'a material name with a leading space is refused');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', 'Arena ', 'aggregate', 'kg') $$, '23514', null, 'a material name with a trailing space is refused');
select lives_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('ca000000-0000-4000-8000-000000000000', 'Arena', 'aggregate', 'kg') $$, 'an owner adds a trimmed material name');
select throws_ok($$ update public.materials set name = 'cemento DE ejemplo' where name = 'Arena' $$, '23505', null, 'renaming a material to a case variant of another is refused');
select throws_ok($$ update public.materials set name = 'Arena ' where name = 'Arena' $$, '23514', null, 'renaming a material with a trailing space is refused');
select results_eq($$ update public.materials set name = 'ARENA' where name = 'Arena' returning name $$, $$ values ('ARENA') $$, 'an owner changes the case of a material''s own name');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'mezcla de EJEMPLO', 250, 10, 19) $$, '23505', null, 'a mix design name differing only in case is refused');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', ' Mezcla de ejemplo ', 250, 10, 19) $$, '23514', null, 'a mix design name with surrounding spaces next to the same name is refused');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Mezcla nueva ', 250, 10, 19) $$, '23514', null, 'a mix design name with a trailing space is refused');
select lives_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Mezcla nueva', 250, 10, 19) $$, 'an owner adds a trimmed mix design name');
select throws_ok($$ update public.mix_designs set name = 'MEZCLA DE EJEMPLO' where name = 'Mezcla nueva' $$, '23505', null, 'renaming a mix design to a case variant of another is refused');
select throws_ok($$ update public.mix_designs set name = ' Mezcla nueva' where name = 'Mezcla nueva' $$, '23514', null, 'renaming a mix design with a leading space is refused');
reset role;
update public.mix_designs set archived_at = now() where id = 'a2000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'MEZCLA de ejemplo', 250, 10, 19) $$, '23505', null, 'an archived mix design keeps its name, in any case');
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$ insert into public.materials (company_id, name, kind, quantity_unit) values ('cb000000-0000-4000-8000-000000000000', 'cemento de ejemplo', 'cement', 'kg') $$, 'another company uses a case variant of a material name company A has');
select lives_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('cb000000-0000-4000-8000-000000000000', 'MEZCLA DE EJEMPLO', 250, 10, 19) $$, 'another company uses a case variant of a mix design name company A has');
reset role;
select results_eq(
  $$ select name from public.materials where company_id = 'ca000000-0000-4000-8000-000000000000' order by name collate "C" $$,
  $$ values ('ARENA'), ('Cemento de ejemplo') $$,
  'company A keeps its two material names as stored'
);

-- An owner whose membership was removed sees nothing (S2).
set local request.jwt.claims to '{}';
update public.memberships set status = 'removed', removed_at = now() where user_id = '0a000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty('select id from public.materials', 'a removed owner sees no material');
select is_empty('select id from public.current_material_prices', 'a removed owner sees no current price');
reset role;
select * from finish();
rollback;
