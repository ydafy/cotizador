-- public.save_mix_design() per role (odd/tasks/costs-mix-designs.md, S2 and S5, T4). It
-- writes a mix design header and its lines in one call, so a failure leaves neither a
-- header without its lines nor a half-edited recipe. It runs as the caller (security
-- invoker), so the RLS policies, grants and triggers of mix_designs and mix_design_lines
-- decide everything: an owner of the company creates, edits and duplicates; a seller of
-- the same company, a user of another company, a user with no company, anon and
-- service_role cannot.
begin;
select plan(56);

-- Fixtures, as in mix_design_lines.test.sql: `ca…`/`cb…` are companies A and B, `0a…`
-- users of company A, `0b…` of company B, and `0c…` a user with no company. `a1…`/`b1…`
-- are materials of companies A and B. Numbers are examples, not partner data.
create temp table saved (label text primary key, id uuid not null);
grant select, insert on saved to authenticated;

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

-- Materials go in as postgres with fixed ids, so the lines below can name them.
insert into public.materials (id, company_id, name, kind, quantity_unit) values
  ('a1000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Cemento de ejemplo', 'cement', 'kg'),
  ('a1000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000000', 'Arena de ejemplo', 'aggregate', 'kg'),
  ('a1000000-0000-4000-8000-000000000003', 'ca000000-0000-4000-8000-000000000000', 'Agua de ejemplo', 'water', 'l'),
  ('a1000000-0000-4000-8000-000000000004', 'ca000000-0000-4000-8000-000000000000', 'Aditivo de ejemplo', 'admixture', 'kg'),
  ('b1000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000000', 'Cemento de B', 'cement', 'kg');

-- The function and who may call it.
select has_function(
  'public', 'save_mix_design',
  array['uuid', 'uuid', 'text', 'bigint', 'numeric', 'numeric', 'jsonb', 'bigint'],
  'save_mix_design(company_id, mix_design_id, name, f''c, slump, max aggregate size, lines, expected_revision) exists'
);
select is(
  (select prosecdef from pg_proc where oid = 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)'::regprocedure),
  false,
  'save_mix_design runs as the caller, so RLS applies'
);
select is(
  (select proconfig from pg_proc where oid = 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)'::regprocedure),
  array['search_path=""'],
  'save_mix_design pins an empty search_path'
);
select is(
  (
    select count(*)::int
    from pg_proc p,
      aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    where p.oid = 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)'::regprocedure
      and acl.grantee = 0
  ),
  0,
  'PUBLIC cannot execute save_mix_design'
);
select ok(
  not has_function_privilege('anon', 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)', 'execute'),
  'anon cannot execute save_mix_design'
);
select ok(
  not has_function_privilege('service_role', 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)', 'execute'),
  'service_role cannot execute save_mix_design'
);
select ok(
  has_function_privilege('authenticated', 'public.save_mix_design(uuid, uuid, text, bigint, numeric, numeric, jsonb, bigint)', 'execute'),
  'authenticated executes save_mix_design'
);

-- Owner of company A: create.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$ insert into saved (label, id)
     select 'original', public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla de ejemplo', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "800.125", "quantity_unit": "kg"}]'
     ) $$,
  'an owner creates a mix design with its lines'
);
select results_eq(
  $$ select m.company_id, m.name, m.strength_kg_cm2, m.slump_cm, m.max_aggregate_size_mm, m.archived_at
     from public.mix_designs m join saved s on s.id = m.id where s.label = 'original' $$,
  $$ values ('ca000000-0000-4000-8000-000000000000'::uuid, 'Mezcla de ejemplo', 250::bigint, 10::numeric, 19::numeric, null::timestamptz) $$,
  'the new header holds what the owner sent, not archived'
);
select results_eq(
  $$ select l.material_id, l.quantity_per_m3
     from public.mix_design_lines l join saved s on s.id = l.mix_design_id
     where s.label = 'original' order by l.material_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 350::numeric),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 800.125::numeric) $$,
  'the new mix design has its lines with exact quantities'
);

-- Keep the cement line's id, to prove an edit keeps a line it does not remove.
insert into saved (label, id)
select 'cement_line', l.id
from public.mix_design_lines l join saved s on s.id = l.mix_design_id
where s.label = 'original' and l.material_id = 'a1000000-0000-4000-8000-000000000001';

-- Edit: rename, change the cement quantity, remove the sand, add the water.
select is(
  public.save_mix_design(
    'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
    'Mezcla editada', 300, 12.5, 9.5,
    '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "360.5", "quantity_unit": "kg"},
      {"material_id": "a1000000-0000-4000-8000-000000000003", "quantity_per_m3": "205", "quantity_unit": "l"}]'
  ),
  (select id from saved where label = 'original'),
  'an owner edits a mix design in place and gets its id back'
);
select results_eq(
  $$ select m.name, m.strength_kg_cm2, m.slump_cm, m.max_aggregate_size_mm
     from public.mix_designs m join saved s on s.id = m.id where s.label = 'original' $$,
  $$ values ('Mezcla editada', 300::bigint, 12.5::numeric, 9.5::numeric) $$,
  'the edit changed the header'
);
select results_eq(
  $$ select l.material_id, l.quantity_per_m3
     from public.mix_design_lines l join saved s on s.id = l.mix_design_id
     where s.label = 'original' order by l.material_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 360.5::numeric),
            ('a1000000-0000-4000-8000-000000000003'::uuid, 205::numeric) $$,
  'the edit changed a quantity, removed a line and added a line'
);
select is(
  (
    select l.id from public.mix_design_lines l join saved s on s.id = l.mix_design_id
    where s.label = 'original' and l.material_id = 'a1000000-0000-4000-8000-000000000001'
  ),
  (select id from saved where label = 'cement_line'),
  'a line the edit keeps is updated in place, not replaced'
);
select is(
  (select count(*)::int from public.mix_designs),
  1,
  'an edit creates no other mix design'
);

-- Duplicate: the owner saves the same lines under a new name, with no id.
select lives_ok(
  $$ insert into saved (label, id)
     select 'copy', public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla editada (copia)', 300, 12.5, 9.5,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "360.5", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000003", "quantity_per_m3": "205", "quantity_unit": "l"}]'
     ) $$,
  'an owner duplicates a mix design as a new one'
);
select isnt(
  (select id from saved where label = 'copy'),
  (select id from saved where label = 'original'),
  'the duplicate is another mix design'
);
select results_eq(
  $$ select l.material_id, l.quantity_per_m3
     from public.mix_design_lines l join saved s on s.id = l.mix_design_id
     where s.label = 'copy' order by l.material_id $$,
  $$ select l.material_id, l.quantity_per_m3
     from public.mix_design_lines l join saved s on s.id = l.mix_design_id
     where s.label = 'original' order by l.material_id $$,
  'the duplicate has the same lines as the original'
);

-- A failed save writes nothing.
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla con material ajeno', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"},
         {"material_id": "b1000000-0000-4000-8000-000000000001", "quantity_per_m3": "10", "quantity_unit": "kg"}]'
     ) $$,
  '23503', null,
  'a new mix design with another company''s material is refused'
);
select is_empty(
  $$ select id from public.mix_designs where name = 'Mezcla con material ajeno' $$,
  'the refused mix design left no header behind'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "b1000000-0000-4000-8000-000000000001", "quantity_per_m3": "10", "quantity_unit": "kg"}]'
     ) $$,
  '23503', null,
  'an edit with another company''s material is refused'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla repetida', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "10", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_duplicate_material',
  'a new mix design with a material twice is refused'
);
select is_empty(
  $$ select id from public.mix_designs where name = 'Mezcla repetida' $$,
  'the mix design with a material twice left no header behind'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "2", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_duplicate_material',
  'an edit with a material twice is refused'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla sin renglones', 250, 10, 19, '[]'
     ) $$,
  '22023', 'mix_design_lines_empty',
  'a mix design without lines is refused'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla larga', 250, 10, 19,
       (select jsonb_agg(jsonb_build_object('material_id', gen_random_uuid(), 'quantity_per_m3', '1', 'quantity_unit', 'kg'))
        from generate_series(1, 51))
     ) $$,
  '22023', 'mix_design_lines_too_many',
  'a mix design with 51 lines is refused'
);
-- Fifty lines pass the cap and reach the foreign key, because the ids name no material.
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla de cincuenta', 250, 10, 19,
       (select jsonb_agg(jsonb_build_object('material_id', gen_random_uuid(), 'quantity_per_m3', '1', 'quantity_unit', 'kg'))
        from generate_series(1, 50))
     ) $$,
  '23503', null,
  'a mix design with 50 lines passes the line cap'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla con renglón nulo', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}, null]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'a null line is refused by name'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla con id numérico', 250, 10, 19,
       '[{"material_id": 1, "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'a line whose material id is not a string is refused by name'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'an edit with a line without a material id is refused by name'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": 1.25, "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'a quantity sent as a JSON number, not exact text, is refused by name'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1"}]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'a line without the unit its quantity was entered in is refused by name'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": 1}]'
     ) $$,
  '22023', 'mix_design_line_invalid',
  'a line whose unit is not a string is refused by name'
);
-- A stale unit: the owner entered the additive's quantity in kg, and the additive
-- changed to liters before the save, which it may while no line uses it.
update public.materials set quantity_unit = 'l' where id = 'a1000000-0000-4000-8000-000000000004';
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Mezcla con unidad vieja', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000004", "quantity_per_m3": "2", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_line_unit_mismatch',
  'a new mix design with a quantity in a unit its material no longer uses is refused'
);
select is_empty(
  $$ select id from public.mix_designs where name = 'Mezcla con unidad vieja' $$,
  'the mix design with a stale unit left no header behind'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Mezcla a medias', 200, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"},
         {"material_id": "a1000000-0000-4000-8000-000000000003", "quantity_per_m3": "205", "quantity_unit": "kg"}]'
     ) $$,
  '22023', 'mix_design_line_unit_mismatch',
  'an edit with a quantity in another unit than its material''s is refused'
);
select is(
  (select count(*)::int from public.mix_design_lines l join saved s on s.id = l.mix_design_id where s.label = 'original'),
  2,
  'the refused edit left the lines as they were'
);

-- Names are compared trimmed of every Unicode space the app's trim removes (S5, S11).
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, E'Mezcla nueva\u00a0', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  '23514', null,
  'a mix design name with a trailing no-break space is refused (S11)'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, E'Mezcla nueva\t', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  '23514', null,
  'a mix design name with a trailing tab is refused (S11)'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, E'\t', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  '23514', null,
  'a whitespace-only mix design name is refused (S5)'
);
select throws_ok(
  $$ insert into public.materials (company_id, name, kind, quantity_unit)
     values ('ca000000-0000-4000-8000-000000000000', E'Cemento de ejemplo\u00a0', 'cement', 'kg') $$,
  '23514', null,
  'a material name with a trailing no-break space is refused (S11)'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'MEZCLA EDITADA', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '23505', null,
  'a name the company already has, in another case, is refused'
);
select results_eq(
  $$ select m.name, m.strength_kg_cm2, l.material_id, l.quantity_per_m3
     from public.mix_designs m join public.mix_design_lines l on l.mix_design_id = m.id
     join saved s on s.id = m.id where s.label = 'original' order by l.material_id $$,
  $$ values ('Mezcla editada', 300::bigint, 'a1000000-0000-4000-8000-000000000001'::uuid, 360.5::numeric),
            ('Mezcla editada', 300::bigint, 'a1000000-0000-4000-8000-000000000003'::uuid, 205::numeric) $$,
  'the refused edits left the header and the lines as they were'
);
select is(
  (select count(*)::int from public.mix_designs),
  2,
  'the refused saves created no mix design'
);

-- An archived mix design is edited like any other and stays archived (stamp_mix_design_archive).
-- Its archive time is fixed and differs from now(), which stays the same for the whole
-- transaction, so only that time proves the edit did not stamp it again.
reset role;
insert into public.mix_designs (id, company_id, name, strength_kg_cm2, slump_cm, max_aggregate_size_mm, archived_at) values
  ('a2000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000000', 'Archivada de ejemplo', 250, 10, 19, '2026-01-02 03:04:05+00');
insert into saved (label, id) values ('archived', 'a2000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'archived'),
       'Mezcla archivada', 300, 12.5, 9.5,
       '[{"material_id": "a1000000-0000-4000-8000-000000000002", "quantity_per_m3": "1.25", "quantity_unit": "kg"}]'
     ) $$,
  'an owner edits an archived mix design'
);
select results_eq(
  $$ select m.name, m.archived_at, l.material_id, l.quantity_per_m3
     from public.mix_designs m join public.mix_design_lines l on l.mix_design_id = m.id
     join saved s on s.id = m.id where s.label = 'archived' $$,
  $$ values ('Mezcla archivada', '2026-01-02 03:04:05+00'::timestamptz, 'a1000000-0000-4000-8000-000000000002'::uuid, 1.25::numeric) $$,
  'the edited archived mix design keeps its archive time and has the new lines'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Del vendedor', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a seller cannot create a mix design'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Del vendedor', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  'P0002', 'mix_design_not_found',
  'a seller cannot edit a mix design'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'De la empresa B', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a user of another company cannot create a mix design in company A'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'De la empresa B', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user of another company cannot edit company A''s mix design'
);
select throws_ok(
  $$ select public.save_mix_design(
       'cb000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'De la empresa B', 250, 10, 19,
       '[{"material_id": "b1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user of another company cannot edit company A''s mix design through their own company'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Sin empresa', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '42501', 'new row violates row-level security policy for table "mix_designs"',
  'a user without a membership cannot create a mix design'
);
select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', (select id from saved where label = 'original'),
       'Sin empresa', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "1", "quantity_unit": "kg"}]'
     ) $$,
  'P0002', 'mix_design_not_found',
  'a user without a membership cannot edit a mix design'
);

-- Anonymous and the service role.
reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Anónima', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '42501', 'permission denied for function save_mix_design',
  'anon cannot save a mix design'
);

reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  $$ select public.save_mix_design(
       'ca000000-0000-4000-8000-000000000000', null, 'Del servicio', 250, 10, 19,
       '[{"material_id": "a1000000-0000-4000-8000-000000000001", "quantity_per_m3": "350", "quantity_unit": "kg"}]'
     ) $$,
  '42501', 'permission denied for function save_mix_design',
  'service_role cannot save a mix design'
);

-- Nobody but company A's owner changed company A's mix designs.
reset role;
select results_eq(
  $$ select m.name, l.material_id, l.quantity_per_m3
     from public.mix_designs m join public.mix_design_lines l on l.mix_design_id = m.id
     order by m.name, l.material_id $$,
  $$ values ('Mezcla archivada', 'a1000000-0000-4000-8000-000000000002'::uuid, 1.25::numeric),
            ('Mezcla editada', 'a1000000-0000-4000-8000-000000000001'::uuid, 360.5::numeric),
            ('Mezcla editada', 'a1000000-0000-4000-8000-000000000003'::uuid, 205::numeric),
            ('Mezcla editada (copia)', 'a1000000-0000-4000-8000-000000000001'::uuid, 360.5::numeric),
            ('Mezcla editada (copia)', 'a1000000-0000-4000-8000-000000000003'::uuid, 205::numeric) $$,
  'the refused callers left every mix design and line as company A''s owner saved it'
);

select * from finish();
rollback;
