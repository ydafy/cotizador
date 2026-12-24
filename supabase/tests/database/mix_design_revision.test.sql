-- The revision of a mix design (odd/tasks/mix-design-save-conflict.md, S1 to S3):
-- save_mix_design raises it with each save and refuses a save that started from another
-- one with mix_design_changed, without changing anything. A caller who cannot see the mix
-- design gets mix_design_not_found whatever revision they send. Two saves at the same
-- moment: scripts/verify/mix-design-saves.harness.ts.
begin;
select plan(29);

-- Fixtures, as in save_mix_design.test.sql. Numbers are examples, not partner data.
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

insert into public.materials (id, company_id, name, kind, quantity_unit) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg'),
  ('a1000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000000', 'Arena de ejemplo', 'aggregate', 'kg');
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Mezcla de ejemplo', 250, 10, 19);

-- The whole header of the mix design with each of its lines, ids included.
create function pg_temp.stored_recipe()
returns table (header jsonb, line jsonb)
language sql
stable
as $$
  select to_jsonb(m), to_jsonb(l)
  from public.mix_designs m
  left join public.mix_design_lines l on l.mix_design_id = m.id
  where m.id = 'a2000000-0000-4000-8000-000000000001'
  order by l.id
$$;
create temp table recipe_before (header jsonb, line jsonb);
grant select on recipe_before to authenticated;
grant execute on function pg_temp.stored_recipe() to authenticated;

select is(
  (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'save_mix_design'),
  1,
  'there is one save_mix_design, not two overloads'
);

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla nueva', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "300", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "700", "quantity_unit": "kg"}]'
     ) $$,
  'an owner creates a mix design'
);
select results_eq(
  $$ select revision from public.mix_designs where name = 'Mezcla nueva' $$,
  array[1::bigint],
  'a created mix design starts at revision 1'
);
select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla editada', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "800", "quantity_unit": "kg"}]',
       1
     ) $$,
  'an edit from the stored revision is saved'
);
select results_eq(
  $$ select name, revision from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Mezcla editada', 2::bigint) $$,
  'the edit raised the revision by one'
);
select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla editada', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "360.5", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "800", "quantity_unit": "kg"}]',
       2
     ) $$,
  'an edit of one quantity is saved'
);
select results_eq(
  $$ select name, revision from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Mezcla editada', 3::bigint) $$,
  'an edit that changes only a line raises the revision too'
);

-- A stale save changes nothing: not the header, not its revision, not a line.
reset role;
truncate recipe_before;
insert into recipe_before select * from pg_temp.stored_recipe();
set local role authenticated;
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla vieja', 300, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       2
     ) $$,
  'P0001', 'mix_design_changed',
  'an edit from an older revision is refused'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla vieja', 300, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       4
     ) $$,
  'P0001', 'mix_design_changed',
  'an edit from a revision that does not exist yet is refused'
);
select results_eq(
  'select * from pg_temp.stored_recipe()',
  'select * from recipe_before',
  'the refused edits left the header, its revision and the lines as they were'
);

-- A save refused for another reason raises no revision either.
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla nueva', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       3
     ) $$,
  '23505', 'duplicate key value violates unique constraint "mix_designs_company_id_lower_name_key"',
  'an edit with the name of another mix design is refused as before'
);
select results_eq(
  'select * from pg_temp.stored_recipe()',
  'select * from recipe_before',
  'that refusal left the mix design and its revision as they were'
);

-- An app installed before the revision does not send it: the last save wins (S3).
select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla sin revisión', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "370", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "810", "quantity_unit": "kg"}]'
     ) $$,
  'a save that sends no revision goes through'
);
select results_eq(
  $$ select name, revision from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Mezcla sin revisión', 4::bigint) $$,
  'a save that sends no revision still raises it'
);

-- Archiving and restoring are not saves of the recipe (S1).
update public.mix_designs set archived_at = now() where id = 'a2000000-0000-4000-8000-000000000001';
select results_eq(
  $$ select name, revision from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Mezcla sin revisión', 4::bigint) $$,
  'an archive leaves the revision alone'
);
select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Mezcla archivada', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "370", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "810", "quantity_unit": "kg"}]',
       4
     ) $$,
  'an edit from before the archive is saved'
);
select results_eq(
  $$ select revision, archived_at is not null from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values (5::bigint, true) $$,
  'the edit raised the revision and the mix design stays archived'
);
update public.mix_designs set archived_at = null where id = 'a2000000-0000-4000-8000-000000000001';
select results_eq(
  $$ select name, revision from public.mix_designs where id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Mezcla archivada', 5::bigint) $$,
  'a restore leaves the revision alone'
);

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-00000000000f', 'Mezcla ausente', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       1
     ) $$,
  'P0002', 'mix_design_not_found',
  'an edit of a mix design that does not exist is not found, with a revision too'
);

-- Seller of company A: neither the stored revision nor another one tells them that the
-- mix design exists.
reset role;
truncate recipe_before;
insert into recipe_before select * from pg_temp.stored_recipe();
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       5
     ) $$,
  'P0002', 'mix_design_not_found',
  'a seller does not find the mix design with its revision'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       1
     ) $$,
  'P0002', 'mix_design_not_found',
  'a seller does not find the mix design with another revision'
);

set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       5
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user of another company does not find the mix design with its revision'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       1
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user of another company does not find the mix design with another revision'
);
select throws_ok(
  $$ select public.save_mix_design(
       'cb000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       1
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user of another company does not find it through their own company'
);

set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       5
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user without a membership does not find the mix design with its revision'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       1
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user without a membership does not find the mix design with another revision'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       5
     ) $$,
  '42501', 'permission denied for function save_mix_design',
  'anon cannot save a mix design with a revision'
);

reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'Ajena', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]',
       5
     ) $$,
  '42501', 'permission denied for function save_mix_design',
  'service_role cannot save a mix design with a revision'
);

reset role;
select results_eq(
  'select * from pg_temp.stored_recipe()',
  'select * from recipe_before',
  'the refused callers left the mix design, its revision and its lines as they were'
);

select * from finish();
rollback;
