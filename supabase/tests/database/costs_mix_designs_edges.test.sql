-- Edge cases for costs and mix designs (odd/tasks/costs-mix-designs.md, S2, S4, S5).
begin;
select plan(11);
insert into public.companies (id, name) values ('ca000000-0000-4000-8000-000000000000', 'Concretos A');
insert into auth.users (id, phone, phone_confirmed_at) values ('0a000000-0000-4000-8000-000000000001', '5215550100001', now());
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values ('ca000000-0000-4000-8000-000000000000', '+5215550100001', 'Dueña A', 'owner', null);
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;
insert into public.materials (id, company_id, name, kind, quantity_unit) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg');
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 10, 19);
insert into public.material_prices (company_id, material_id, price_cents, purchase_unit, valid_from) values
  ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 100, 'kg', '2026-01-01');

set local role authenticated;
select throws_ok($$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'NaN') $$, '23514', null, 'a quantity is not NaN');
select throws_ok($$ insert into public.mix_design_lines (company_id, mix_design_id, material_id, quantity_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Infinity') $$, '23514', null, 'a quantity is finite');
select throws_ok($$ insert into public.materials (company_id, name, kind, quantity_unit, density_kg_per_m3) values ('ca000000-0000-4000-8000-000000000000', 'Densidad NaN', 'other', 'kg', 'NaN') $$, '23514', null, 'a density is not NaN');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Revenimiento NaN', 250, 'NaN', 19) $$, '23514', null, 'a slump is not NaN');
select throws_ok($$ insert into public.mix_designs (company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values ('ca000000-0000-4000-8000-000000000000', 'Agregado infinito', 250, 10, 'Infinity') $$, '23514', null, 'a maximum aggregate size is finite');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_cents, purchase_unit, bag_kg, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'bag', 'NaN', '2026-02-01') $$, '23514', null, 'the kg of a bag is not NaN');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_cents, purchase_unit, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', '-infinity') $$, '23514', null, 'an effective date is finite (past)');
select throws_ok($$ insert into public.material_prices (company_id, material_id, price_cents, purchase_unit, valid_from) values ('ca000000-0000-4000-8000-000000000000', 'a1000000-0000-4000-8000-000000000001', 1, 'kg', 'infinity') $$, '23514', null, 'an effective date is finite (future)');
reset role;
select throws_ok($$ truncate public.material_prices $$, 'P0001', 'material prices are append-only', 'nobody truncates prices, not even postgres');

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
