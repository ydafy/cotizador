-- public.memberships per role and public.claim_invitation()
-- (odd/tasks/companies-roles-invitations.md, S4, S6, S7 and S8). A seller sees their own
-- membership and an owner sees their company's. An owner removes a seller other than
-- themselves; nobody else writes a membership from the client, and nobody changes their
-- own role or company. claim_invitation() turns the caller's pending invitation into
-- their membership, once.
begin;
select plan(56);

-- Fixtures. The ids are fixed so each role switch can name its user in
-- `request.jwt.claims` without a query: `ca…`/`cb…` are companies A and B, `0a…` users
-- of company A, `0b…` of company B, and `0c…` users with no company yet. The functions
-- `postgres` creates are not executable by PUBLIC (supabase/schemas/00_defaults.sql),
-- so this file switches roles inline instead of through a pg_temp helper.
create temp table fixtures (name text primary key, id uuid not null);
grant select on fixtures to authenticated, anon;

insert into fixtures (name, id) values
  ('company_a', 'ca000000-0000-4000-8000-000000000000'),
  ('company_b', 'cb000000-0000-4000-8000-000000000000'),
  ('owner_a', '0a000000-0000-4000-8000-000000000001'),
  ('seller_a', '0a000000-0000-4000-8000-000000000002'),
  ('seller_a2', '0a000000-0000-4000-8000-000000000003'),
  ('owner_b', '0b000000-0000-4000-8000-000000000001'),
  ('outsider', '0c000000-0000-4000-8000-000000000001'),
  ('newcomer', '0c000000-0000-4000-8000-000000000002'),
  ('expired_invitee', '0c000000-0000-4000-8000-000000000003'),
  ('revoked_invitee', '0c000000-0000-4000-8000-000000000004'),
  ('unconfirmed_invitee', '0c000000-0000-4000-8000-000000000005'),
  ('twice_invitee', '0c000000-0000-4000-8000-000000000006');

insert into public.companies (id, name) values
  ('ca000000-0000-4000-8000-000000000000', 'Concretos A'),
  ('cb000000-0000-4000-8000-000000000000', 'Concretos B');

-- Supabase Auth stores a phone without the leading '+'. The unconfirmed invitee never
-- entered their code.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550300001', now()),
  ('0a000000-0000-4000-8000-000000000002', '5215550300002', now()),
  ('0a000000-0000-4000-8000-000000000003', '5215550300003', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550300004', now()),
  ('0c000000-0000-4000-8000-000000000001', '5215550300005', now()),
  ('0c000000-0000-4000-8000-000000000002', '5215550300006', now()),
  ('0c000000-0000-4000-8000-000000000003', '5215550300007', now()),
  ('0c000000-0000-4000-8000-000000000004', '5215550300008', now()),
  ('0c000000-0000-4000-8000-000000000005', '5215550300009', null),
  ('0c000000-0000-4000-8000-000000000006', '5215550300010', now());

-- The bootstrap script invites each owner (no inviter), and owner A invites two sellers.
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values
  ('ca000000-0000-4000-8000-000000000000', '+5215550300001', 'Dueña A', 'owner', null),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300002',
    'Vendedor A',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300003',
    'Vendedora A2',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  ),
  ('cb000000-0000-4000-8000-000000000000', '+5215550300004', 'Dueño B', 'owner', null);

-- Each invited user claims their invitation, as the app does after sign-in.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;

-- Invitations nobody has claimed yet: one pending, one past expires_at, one revoked by
-- owner A, one for a phone nobody confirmed, and one phone invited by both companies,
-- by B last.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300006',
    'Recién llegado',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300007',
    'Tarde',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now() - interval '8 days',
    now() - interval '1 day'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300008',
    'Revocado',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300009',
    'Sin confirmar',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550300010',
    'Dos veces en A',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now() - interval '1 hour',
    now() + interval '7 days'
  ),
  (
    'cb000000-0000-4000-8000-000000000000',
    '+5215550300010',
    'Dos veces en B',
    'seller',
    '0b000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  );
update public.invitations set status = 'revoked' where phone_e164 = '+5215550300008';

-- Grants.
select table_privs_are('public', 'memberships', 'anon', array[]::text[],
  'anon has no privilege on memberships');
select table_privs_are('public', 'memberships', 'authenticated', array['SELECT'],
  'authenticated selects memberships and updates only the status column');
select table_privs_are('public', 'memberships', 'service_role', array['SELECT'],
  'service_role only selects memberships');
select policies_are('public', 'memberships', array[
  'members_select_own_membership',
  'owners_remove_sellers',
  'owners_select_company_memberships'
], 'memberships has exactly the expected policies');
select ok(
  has_function_privilege('authenticated', 'private.company_ids_with_role(public.company_role[])', 'execute')
    and not has_function_privilege('anon', 'private.company_ids_with_role(public.company_role[])', 'execute')
    and has_function_privilege('authenticated', 'public.claim_invitation()', 'execute')
    and not has_function_privilege('anon', 'public.claim_invitation()', 'execute')
    and not has_function_privilege('service_role', 'public.claim_invitation()', 'execute'),
  'only authenticated executes claim_invitation and the RLS helper'
);

-- Seller of company A: sees their own membership and changes nothing.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select user_id from public.memberships',
  $$ select id from fixtures where name = 'seller_a' $$,
  'a seller sees only their own membership'
);
select throws_ok(
  $$ update public.memberships set role = 'owner' where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  '42501', 'permission denied for table memberships',
  'a seller cannot change their own role'
);
select throws_ok(
  $$ update public.memberships set company_id = 'cb000000-0000-4000-8000-000000000000'
     where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  '42501', 'permission denied for table memberships',
  'a seller cannot change their own company'
);
select throws_ok(
  $$ insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
     select company_id, '0c000000-0000-4000-8000-000000000001', 'seller', 'Colado', '+5215550300005', invitation_id
     from public.memberships $$,
  '42501', 'permission denied for table memberships',
  'a seller cannot create a membership'
);
select throws_ok(
  $$ delete from public.memberships where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  '42501', 'permission denied for table memberships',
  'a seller cannot delete a membership'
);
-- Only an owner removes: these update nothing.
update public.memberships set status = 'removed'
where user_id in ('0a000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000003');

-- Owner of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select user_id from public.memberships order by user_id',
  $$ select id from fixtures where name in ('owner_a', 'seller_a', 'seller_a2') order by id $$,
  'an owner sees every membership of their company'
);
select throws_ok(
  $$ update public.memberships set role = 'seller' where user_id = '0a000000-0000-4000-8000-000000000001' $$,
  '42501', 'permission denied for table memberships',
  'an owner cannot change their own role'
);
select throws_ok(
  $$ update public.memberships set role = 'owner' where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  '42501', 'permission denied for table memberships',
  'an owner cannot change a seller''s role'
);
select throws_ok(
  $$ insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
     select company_id, '0c000000-0000-4000-8000-000000000001', 'seller', 'Colado', '+5215550300005', invitation_id
     from public.memberships limit 1 $$,
  '42501', 'permission denied for table memberships',
  'an owner cannot create a membership'
);
select throws_ok(
  $$ delete from public.memberships where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  '42501', 'permission denied for table memberships',
  'an owner cannot delete a membership'
);
-- An owner never removes themselves: this updates nothing.
update public.memberships set status = 'removed'
where user_id = '0a000000-0000-4000-8000-000000000001';

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select user_id from public.memberships',
  $$ select id from fixtures where name = 'owner_b' $$,
  'a user of another company never sees company A''s memberships'
);
-- Another company's owner cannot remove company A's seller: this updates nothing.
update public.memberships set status = 'removed'
where user_id = '0a000000-0000-4000-8000-000000000002';

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.memberships',
  'a user without a membership sees none'
);

reset role;
select results_eq(
  $$ select status::text from public.memberships where company_id = 'ca000000-0000-4000-8000-000000000000' $$,
  array['active', 'active', 'active'],
  'a seller, another company''s owner and an owner removing themselves remove nobody'
);

-- Anonymous.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.memberships',
  '42501', 'permission denied for table memberships',
  'anon cannot read memberships'
);
select throws_ok(
  $$ update public.memberships set status = 'removed' $$,
  '42501', 'permission denied for table memberships',
  'anon cannot remove a membership'
);
select throws_ok(
  'select public.claim_invitation()',
  '42501', 'permission denied for function claim_invitation',
  'anon cannot claim an invitation'
);

-- The service role reads memberships and writes none.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select results_eq(
  'select count(*)::int from public.memberships',
  array[4],
  'service_role reads every membership'
);
select throws_ok(
  $$ update public.memberships set status = 'removed' $$,
  '42501', 'permission denied for table memberships',
  'service_role cannot remove a membership'
);

-- Owner A removes seller A2; a removed membership stays removed.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$ update public.memberships set status = 'removed' where user_id = '0a000000-0000-4000-8000-000000000003' $$,
  'an owner removes a seller'
);
update public.memberships set status = 'active'
where user_id = '0a000000-0000-4000-8000-000000000003';

reset role;
select results_eq(
  $$ select status::text, removed_by, removed_at = now() from public.memberships
     where user_id = '0a000000-0000-4000-8000-000000000003' $$,
  $$ values ('removed', '0a000000-0000-4000-8000-000000000001'::uuid, true) $$,
  'a removal stays removed and stamps the owner who removed and when'
);

-- History moves only forward, even for `postgres`, which skips every grant and policy.
select throws_ok(
  $$ update public.memberships set status = 'active' where user_id = '0a000000-0000-4000-8000-000000000003' $$,
  'P0001', 'a membership moves only from active to removed',
  'a removed membership never returns to active'
);
select throws_ok(
  $$ update public.memberships set role = 'owner' where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  'P0001', 'only the status of a membership changes',
  'the membership itself never changes'
);
select throws_ok(
  $$ update public.memberships set status = 'removed' where user_id = '0a000000-0000-4000-8000-000000000001' $$,
  'P0001', 'nobody removes their own membership',
  'an owner never removes themselves'
);
select throws_ok(
  $$ insert into public.memberships (company_id, user_id, role, status, display_name, phone_e164, invitation_id)
     select 'ca000000-0000-4000-8000-000000000000', '0c000000-0000-4000-8000-000000000001', 'seller',
       'removed', 'Colado', '+5215550300005', id
     from public.invitations where phone_e164 = '+5215550300006' $$,
  'P0001', 'a membership is created active',
  'a membership is created active'
);
select throws_ok(
  $$ insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
     select 'cb000000-0000-4000-8000-000000000000', '0a000000-0000-4000-8000-000000000002', 'seller',
       'Vendedor A en B', '+5215550300002', id
     from public.invitations where phone_e164 = '+5215550300010' and company_id = 'cb000000-0000-4000-8000-000000000000' $$,
  '23505', null,
  'a user has one active membership'
);

-- claim_invitation() is idempotent: a second call returns the same membership and
-- adds nothing.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select id from public.claim_invitation()',
  $$ select id from public.memberships where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  'claiming again returns the caller''s membership'
);
select results_eq(
  'select id from public.claim_invitation()',
  $$ select id from public.memberships where user_id = '0a000000-0000-4000-8000-000000000002' $$,
  'claiming a third time returns the same membership'
);

reset role;
select results_eq(
  $$ select
       (select count(*)::int from public.memberships where user_id = '0a000000-0000-4000-8000-000000000002'),
       (select count(*)::int from public.invitations where phone_e164 = '+5215550300002'),
       (select status::text from public.invitations where phone_e164 = '+5215550300002') $$,
  $$ values (1, 1, 'accepted') $$,
  'claiming again adds no membership and changes no invitation'
);

-- Only a pending, unexpired invitation for the caller's confirmed phone is claimable.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'a user without an invitation gets nothing from a company with pending invitations'
);
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'an invitation past expires_at is not claimable'
);
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'a revoked invitation is not claimable'
);
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'an invitation for an unconfirmed phone is not claimable'
);
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'a removed seller cannot claim their membership back'
);

-- A pending invitation becomes the caller's membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq(
  $$ select company_id, user_id, role::text, status::text, display_name, phone_e164
     from public.claim_invitation() $$,
  $$ values (
       'ca000000-0000-4000-8000-000000000000'::uuid,
       '0c000000-0000-4000-8000-000000000002'::uuid,
       'seller', 'active', 'Recién llegado', '+5215550300006'
     ) $$,
  'claiming a pending invitation creates the caller''s membership in its company'
);

reset role;
select results_eq(
  $$ select i.status::text, i.accepted_by, m.invitation_id = i.id
     from public.invitations i
     join public.memberships m on m.user_id = '0c000000-0000-4000-8000-000000000002'
     where i.phone_e164 = '+5215550300006' $$,
  $$ values ('accepted', '0c000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'claiming stamps the invitation accepted by the caller, and the membership names it'
);
-- The clock at the claim, not the start of its transaction: a claim that waited on
-- the caller's claim lock can take an invitation created after its transaction began.
select ok(
  (select accepted_at > now() and accepted_at <= clock_timestamp()
   from public.invitations where phone_e164 = '+5215550300006'),
  'claiming stamps the time of the claim itself'
);

-- The newest pending invitation wins; the older one of the other company stays pending.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select results_eq(
  'select company_id from public.claim_invitation()',
  $$ select id from fixtures where name = 'company_b' $$,
  'claiming takes the newest pending invitation'
);

reset role;
select results_eq(
  $$ select status::text from public.invitations
     where phone_e164 = '+5215550300010' order by created_at $$,
  array['pending', 'accepted'],
  'the older invitation of the other company stays pending'
);

-- Two claims of one user at once must not each take a different company's invitation:
-- the second would fail on the one-active-membership index instead of returning the
-- first one's membership. Each claim takes a transaction lock for its caller before it
-- reads anything, so they run one at a time. pgTAP has one session, so this checks the
-- lock; the race itself needs two sessions.
select ok(
  exists (
    select 1 from pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid() and granted
      and objsubid = 2
      and classid = hashtext('public.claim_invitation')::oid
      and objid = hashtext('0c000000-0000-4000-8000-000000000006')::oid
  ),
  'a claim holds its caller''s claim lock until the transaction ends'
);

-- A user of another company claims only their own membership.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  'select company_id from public.claim_invitation()',
  $$ select id from fixtures where name = 'company_b' $$,
  'a user of another company gets only their own membership'
);

-- A member whose membership exists without any claim in this transaction, so only
-- the claim below can take their lock.
reset role;
insert into auth.users (id, phone, phone_confirmed_at)
values ('0b000000-0000-4000-8000-000000000009', '5215550300099', now());
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values ('cb000000-0000-4000-8000-000000000000', '+5215550300099', 'Sin reclamar', 'seller', null);
insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
select company_id, '0b000000-0000-4000-8000-000000000009', role, display_name, phone_e164, id
from public.invitations where phone_e164 = '+5215550300099';
set local role authenticated;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000009", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;
select ok(
  exists (
    select 1 from pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid() and granted
      and objsubid = 2
      and classid = hashtext('public.claim_invitation')::oid
      and objid = hashtext('0b000000-0000-4000-8000-000000000009')::oid
  ),
  'a claim that returns an existing membership takes the claim lock first'
);
set local role authenticated;

-- Re-inviting a removed seller creates a new membership and keeps the removed one.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550300003', 'Vendedora A2', 'seller') $$,
  'an owner invites a removed seller again'
);
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok(
  'select public.claim_invitation()',
  'the re-invited seller claims the new invitation'
);

reset role;
select results_eq(
  $$ select status::text from public.memberships
     where user_id = '0a000000-0000-4000-8000-000000000003' order by status $$,
  array['active', 'removed'],
  'the re-invited seller has a new active membership next to the removed one'
);

-- An invitation from before a seller's removal never gives the membership back (S4,
-- S6). Two requests of the app can interleave: the owner's check that the phone is no
-- member passes, the seller claims their first invitation, and the owner's insert adds
-- a second one. Removing the seller then leaves that second one pending.
reset role;
insert into auth.users (id, phone, phone_confirmed_at)
values ('0a000000-0000-4000-8000-000000000005', '5215550300030', now());
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by, created_at)
values (
  'ca000000-0000-4000-8000-000000000000', '+5215550300030', 'Vendedor S', 'seller',
  '0a000000-0000-4000-8000-000000000001', now() - interval '2 hours'
);
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000005", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;
-- The database now refuses an invitation for an active member (invitations.test.sql),
-- so the interleaved insert, whose check ran before the claim committed, skips that
-- trigger here, inside this transaction.
alter table public.invitations disable trigger invitations_check_target;
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by, created_at)
values (
  'ca000000-0000-4000-8000-000000000000', '+5215550300030', 'Vendedor S otra vez', 'seller',
  '0a000000-0000-4000-8000-000000000001', now() - interval '1 hour'
);
alter table public.invitations enable trigger invitations_check_target;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.memberships set status = 'removed'
where user_id = '0a000000-0000-4000-8000-000000000005';
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'an invitation created before a seller''s removal does not give the membership back'
);

reset role;
select results_eq(
  $$ select
       (select array_agg(status::text) from public.memberships
        where user_id = '0a000000-0000-4000-8000-000000000005'),
       (select array_agg(status::text order by created_at) from public.invitations
        where phone_e164 = '+5215550300030') $$,
  $$ values (array['removed'], array['accepted', 'pending']) $$,
  'the refused claim adds no membership and leaves the old invitation pending'
);

-- An invitation the owner sends after the removal is claimable.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
update public.invitations set status = 'revoked'
where phone_e164 = '+5215550300030' and status = 'pending';
insert into public.invitations (company_id, phone_e164, display_name, role)
values ('ca000000-0000-4000-8000-000000000000', '+5215550300030', 'Vendedor S de vuelta', 'seller');
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select results_eq(
  'select display_name, status::text from public.claim_invitation()',
  $$ values ('Vendedor S de vuelta', 'active') $$,
  'an invitation created after the removal gives a new membership'
);

-- One active owner per company, in the database. The bootstrap's first owner
-- invitation of company C went stale while its owner was still claiming it, the
-- bootstrap then invited another phone as owner, and that claim committed: company C
-- has its owner, and the second owner invitation is pending.
reset role;
insert into public.companies (id, name)
values ('cc000000-0000-4000-8000-000000000000', 'Concretos C');
insert into auth.users (id, phone, phone_confirmed_at) values
  ('0d000000-0000-4000-8000-000000000001', '5215550300040', now()),
  ('0d000000-0000-4000-8000-000000000002', '5215550300041', now()),
  ('0d000000-0000-4000-8000-000000000003', '5215550300042', now());
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values (
  'cc000000-0000-4000-8000-000000000000', '+5215550300040', 'Dueño C', 'owner', null,
  now() - interval '8 days', now() - interval '1 day'
);
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values ('cc000000-0000-4000-8000-000000000000', '+5215550300041', 'Otro dueño C', 'owner', null);
insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
select company_id, '0d000000-0000-4000-8000-000000000001', role, display_name, phone_e164, id
from public.invitations where phone_e164 = '+5215550300040';

set local role authenticated;
set local request.jwt.claims to '{"sub": "0d000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok(
  'select public.claim_invitation()',
  'P0001', 'no_pending_invitation',
  'an owner invitation is not claimable once its company has an active owner'
);

reset role;
select results_eq(
  $$ select
       (select count(*)::int from public.memberships
        where company_id = 'cc000000-0000-4000-8000-000000000000'),
       (select status::text from public.invitations where phone_e164 = '+5215550300041') $$,
  $$ values (1, 'pending') $$,
  'the refused owner claim adds no membership and leaves the invitation pending'
);
select throws_ok(
  $$ insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
     select company_id, '0d000000-0000-4000-8000-000000000003', 'owner', 'Tercero C', '+5215550300042', id
     from public.invitations where phone_e164 = '+5215550300041' $$,
  '23505', null,
  'a company has one active owner, even for postgres'
);

-- An owner removes only sellers, never another owner (S6). The database keeps one
-- owner per company (above), so this check of the policy itself lifts that rule inside
-- this transaction: it skips the invitation trigger, drops the index, and adds a
-- second owner of company A directly.
insert into auth.users (id, phone, phone_confirmed_at)
values ('0a000000-0000-4000-8000-000000000004', '5215550300020', now());
alter table public.invitations disable trigger invitations_check_target;
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values ('ca000000-0000-4000-8000-000000000000', '+5215550300020', 'Socio A', 'owner', null);
alter table public.invitations enable trigger invitations_check_target;
drop index public.memberships_company_id_role_idx;
insert into public.memberships (company_id, user_id, role, display_name, phone_e164, invitation_id)
select company_id, '0a000000-0000-4000-8000-000000000004', role, display_name, phone_e164, id
from public.invitations where phone_e164 = '+5215550300020';
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty(
  $$ update public.memberships set status = 'removed'
     where user_id = '0a000000-0000-4000-8000-000000000004' returning id $$,
  'an owner cannot remove another owner of their company'
);
reset role;

select * from finish();
rollback;
