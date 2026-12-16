-- public.companies per role (odd/tasks/companies-roles-invitations.md, S4 and S8):
-- members of a company see it, and no client writes one. The bootstrap script
-- (service_role) creates companies. Access comes from the live memberships table, so a
-- removal applies on the next request.
begin;
select plan(19);

-- Fixtures. The ids are fixed so each role switch can name its user in
-- `request.jwt.claims` without a query: `ca…`/`cb…` are companies A and B, `0a…` users
-- of company A, `0b…` of company B, and `0c…` a user with no company. The functions
-- `postgres` creates are not executable by PUBLIC (supabase/schemas/00_defaults.sql),
-- so this file switches roles inline instead of through a pg_temp helper.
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

-- Supabase Auth stores a phone without the leading '+'.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550100001', now()),
  ('0a000000-0000-4000-8000-000000000002', '5215550100002', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550100003', now()),
  ('0c000000-0000-4000-8000-000000000001', '5215550100004', now());

-- The bootstrap script invites each owner (no inviter), and owner A invites seller A.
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

-- Each invited user claims their invitation, as the app does after sign-in.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;

-- Grants.
select table_privs_are('public', 'companies', 'anon', array[]::text[],
  'anon has no privilege on companies');
select table_privs_are('public', 'companies', 'authenticated', array['SELECT'],
  'authenticated only selects companies');
select table_privs_are('public', 'companies', 'service_role', array['INSERT', 'SELECT'],
  'service_role inserts and selects companies, for the bootstrap script');

-- Owner of company A.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.companies',
  $$ select id from fixtures where name = 'company_a' $$,
  'an owner sees only their company'
);
select throws_ok(
  $$ insert into public.companies (name) values ('Concretos C') $$,
  '42501', 'permission denied for table companies',
  'an owner cannot create a company'
);
select throws_ok(
  $$ update public.companies set name = 'Renombrada' where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'an owner cannot rename their company'
);
select throws_ok(
  $$ delete from public.companies where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'an owner cannot delete their company'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select id from public.companies',
  $$ select id from fixtures where name = 'company_a' $$,
  'a seller sees only their company'
);
select throws_ok(
  $$ insert into public.companies (name) values ('Concretos C') $$,
  '42501', 'permission denied for table companies',
  'a seller cannot create a company'
);
select throws_ok(
  $$ update public.companies set name = 'Renombrada' where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'a seller cannot rename their company'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select id from public.companies',
  $$ select id from fixtures where name = 'company_b' $$,
  'a user of another company never sees company A'
);
select throws_ok(
  $$ update public.companies set name = 'Robada' where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'a user of another company cannot rename company A'
);

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.companies',
  'a user without a membership sees no company'
);

-- Anonymous.
reset role;
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.companies',
  '42501', 'permission denied for table companies',
  'anon cannot read companies'
);
select throws_ok(
  $$ insert into public.companies (name) values ('Concretos C') $$,
  '42501', 'permission denied for table companies',
  'anon cannot create a company'
);

-- The service role, which the bootstrap script uses.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select lives_ok(
  $$ insert into public.companies (name) values ('Concretos C') $$,
  'service_role creates a company'
);
select throws_ok(
  $$ update public.companies set name = 'Renombrada' where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'service_role cannot rename a company'
);
select throws_ok(
  $$ delete from public.companies where id = 'ca000000-0000-4000-8000-000000000000' $$,
  '42501', 'permission denied for table companies',
  'service_role cannot delete a company'
);

-- A removal applies on the next request: owner A removes seller A, who then sees no
-- company.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.memberships
set status = 'removed'
where user_id = '0a000000-0000-4000-8000-000000000002';

set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.companies',
  'a removed seller sees their company no longer'
);

reset role;
select * from finish();
rollback;
