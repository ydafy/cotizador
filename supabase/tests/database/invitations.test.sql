-- public.invitations per role and private.before_user_created, the Before User Created
-- hook (odd/tasks/companies-roles-invitations.md, S3, S6, S7 and S8). An owner invites
-- sellers of their company and revokes a pending invitation; nobody else writes one
-- from the client. Each invitation moves only forward, with the actor and time stamped,
-- and is never deleted. The hook lets a phone with a pending, unexpired invitation
-- create its account and refuses everything else with one message.
begin;
select plan(68);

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

-- Companies C and D have no owner yet.
insert into public.companies (id, name) values
  ('ca000000-0000-4000-8000-000000000000', 'Concretos A'),
  ('cb000000-0000-4000-8000-000000000000', 'Concretos B'),
  ('cc000000-0000-4000-8000-000000000000', 'Concretos C'),
  ('cd000000-0000-4000-8000-000000000000', 'Concretos D');

-- Supabase Auth stores a phone without the leading '+'.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('0a000000-0000-4000-8000-000000000001', '5215550200001', now()),
  ('0a000000-0000-4000-8000-000000000002', '5215550200002', now()),
  ('0b000000-0000-4000-8000-000000000001', '5215550200003', now()),
  ('0c000000-0000-4000-8000-000000000001', '5215550200004', now());

-- The bootstrap script invites each owner (no inviter), and owner A invites seller A.
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values
  ('ca000000-0000-4000-8000-000000000000', '+5215550200001', 'Dueña A', 'owner', null),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550200002',
    'Vendedor A',
    'seller',
    '0a000000-0000-4000-8000-000000000001'
  ),
  ('cb000000-0000-4000-8000-000000000000', '+5215550200003', 'Dueño B', 'owner', null);

-- Each invited user claims their invitation, as the app does after sign-in.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
do $$ begin perform public.claim_invitation(); end $$;
reset role;

-- Pending invitations nobody has claimed yet, one per company, and one of company A
-- past expires_at that nothing has marked expired.
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550200011',
    'Pendiente A',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  ),
  (
    'cb000000-0000-4000-8000-000000000000',
    '+5215550200012',
    'Pendiente B',
    'seller',
    '0b000000-0000-4000-8000-000000000001',
    now(),
    now() + interval '7 days'
  ),
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550200013',
    'Caducada A',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now() - interval '8 days',
    now() - interval '1 day'
  );

-- Grants.
select table_privs_are('public', 'invitations', 'anon', array[]::text[],
  'anon has no privilege on invitations');
select table_privs_are('public', 'invitations', 'authenticated', array['SELECT'],
  'authenticated selects invitations and writes only the columns granted below');
select table_privs_are('public', 'invitations', 'service_role', array['INSERT', 'SELECT'],
  'service_role inserts and selects invitations, for the bootstrap script');
select table_privs_are('public', 'invitations', 'supabase_auth_admin', array['SELECT'],
  'supabase_auth_admin only selects invitations, for the sign-up hook');
select policies_are('public', 'invitations', array[
  'auth_hook_selects_pending_invitations',
  'owners_invite_sellers',
  'owners_revoke_pending_invitations',
  'owners_select_company_invitations'
], 'invitations has exactly the expected policies');

-- Owner of company A: sees and writes only company A's invitations.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select distinct company_id from public.invitations',
  $$ select id from fixtures where name = 'company_a' $$,
  'an owner sees only their company''s invitations'
);
select results_eq(
  'select count(*)::int from public.invitations',
  array[4],
  'an owner sees every invitation of their company'
);
select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200021', 'Nuevo', 'seller') $$,
  'an owner invites a seller by phone'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200022', 'Socio', 'owner') $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'an owner cannot invite another owner'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('cb000000-0000-4000-8000-000000000000', '+5215550200022', 'Infiltrado', 'seller') $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'an owner cannot invite into another company'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role, status)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200022', 'Nuevo', 'seller', 'accepted') $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot set the status of a new invitation'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200022', 'Nuevo', 'seller',
       '0b000000-0000-4000-8000-000000000001') $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot set who invited'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role, expires_at)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200022', 'Nuevo', 'seller',
       now() + interval '1 year') $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot set when an invitation expires'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '5215550200022', 'Nuevo', 'seller') $$,
  '23514', null,
  'a phone must be E.164 with its leading plus'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200021', 'Otra vez', 'seller') $$,
  '23505', null,
  'a company has one pending invitation per phone'
);
select lives_ok(
  $$ update public.invitations set status = 'revoked' where phone_e164 = '+5215550200011' $$,
  'an owner revokes a pending invitation'
);
select throws_ok(
  $$ update public.invitations set status = 'accepted' where phone_e164 = '+5215550200021' $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'an owner cannot accept an invitation'
);
select throws_ok(
  $$ update public.invitations set status = 'expired' where phone_e164 = '+5215550200021' $$,
  'P0001', 'a pending invitation expires only after expires_at',
  'an owner cannot expire a pending invitation'
);
select is_empty(
  $$ update public.invitations set status = 'expired'
     where phone_e164 = '+5215550200013' returning id $$,
  'an owner cannot expire an invitation past expires_at'
);
select throws_ok(
  $$ update public.invitations set phone_e164 = '+5215550200099' where phone_e164 = '+5215550200021' $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot change the phone of an invitation'
);
select throws_ok(
  $$ update public.invitations set revoked_by = null where phone_e164 = '+5215550200011' $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot change who revoked an invitation'
);
select throws_ok(
  $$ delete from public.invitations where phone_e164 = '+5215550200021' $$,
  '42501', 'permission denied for table invitations',
  'an owner cannot delete an invitation'
);
-- Revoked is final: the policy only reaches pending rows, so this updates nothing.
update public.invitations set status = 'pending' where phone_e164 = '+5215550200011';

reset role;
select results_eq(
  $$ select status::text, revoked_by, revoked_at = now() from public.invitations
     where phone_e164 = '+5215550200011' $$,
  $$ values ('revoked', '0a000000-0000-4000-8000-000000000001'::uuid, true) $$,
  'a revocation stays revoked and stamps the owner who revoked and when'
);
select results_eq(
  $$ select status::text, invited_by, expires_at - created_at, created_at = now()
     from public.invitations where phone_e164 = '+5215550200021' $$,
  $$ values ('pending', '0a000000-0000-4000-8000-000000000001'::uuid, interval '7 days', true) $$,
  'a new invitation is pending, names the owner who invited, and expires 7 days after it is created'
);

-- Seller of company A: sees no invitation and writes none.
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select is_empty(
  'select id from public.invitations',
  'a seller sees no invitation'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200023', 'Amigo', 'seller') $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'a seller cannot invite'
);
update public.invitations set status = 'revoked' where phone_e164 = '+5215550200021';
select throws_ok(
  $$ delete from public.invitations where phone_e164 = '+5215550200021' $$,
  '42501', 'permission denied for table invitations',
  'a seller cannot delete an invitation'
);

-- Owner of company B, another company.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select distinct company_id from public.invitations',
  $$ select id from fixtures where name = 'company_b' $$,
  'a user of another company never sees company A''s invitations'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200024', 'Infiltrado', 'seller') $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'a user of another company cannot invite into company A'
);
update public.invitations set status = 'revoked' where phone_e164 = '+5215550200021';

-- A signed-in user without a membership.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select is_empty(
  'select id from public.invitations',
  'a user without a membership sees no invitation'
);

reset role;
select results_eq(
  $$ select status::text from public.invitations where phone_e164 = '+5215550200021' $$,
  array['pending'],
  'neither a seller nor a user of another company revokes company A''s invitation'
);

-- Anonymous.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select throws_ok(
  'select id from public.invitations',
  '42501', 'permission denied for table invitations',
  'anon cannot read invitations'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200025', 'Anónimo', 'seller') $$,
  '42501', 'permission denied for table invitations',
  'anon cannot invite'
);
select throws_ok(
  $$ update public.invitations set status = 'revoked' where phone_e164 = '+5215550200021' $$,
  '42501', 'permission denied for table invitations',
  'anon cannot revoke an invitation'
);

-- The service role, which the bootstrap script uses to invite an owner.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('cc000000-0000-4000-8000-000000000000', '+5215550200026', 'Socia C', 'owner') $$,
  'service_role invites the owner of a company without one'
);
select results_eq(
  $$ select invited_by from public.invitations where phone_e164 = '+5215550200026' $$,
  array[null::uuid],
  'an invitation from the bootstrap script has no inviter'
);
select throws_ok(
  $$ update public.invitations set status = 'revoked' where phone_e164 = '+5215550200026' $$,
  '42501', 'permission denied for table invitations',
  'service_role cannot change an invitation'
);
select throws_ok(
  $$ delete from public.invitations where phone_e164 = '+5215550200026' $$,
  '42501', 'permission denied for table invitations',
  'service_role cannot delete an invitation'
);

-- History moves only forward, even for `postgres`, which skips every grant and policy.
reset role;

select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role, status)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200027', 'Nuevo', 'seller', 'expired') $$,
  'P0001', 'an invitation is created pending',
  'an invitation is created pending'
);
select throws_ok(
  $$ update public.invitations set status = 'pending' where phone_e164 = '+5215550200011' $$,
  'P0001', 'an invitation moves only from pending to accepted, revoked or expired',
  'a revoked invitation never returns to pending'
);
select throws_ok(
  $$ update public.invitations set status = 'revoked' where phone_e164 = '+5215550200002' $$,
  'P0001', 'an invitation moves only from pending to accepted, revoked or expired',
  'an accepted invitation is never revoked'
);
select throws_ok(
  $$ update public.invitations set display_name = 'Otro' where phone_e164 = '+5215550200021' $$,
  'P0001', 'only the status of an invitation changes',
  'the invitation itself never changes'
);
select throws_ok(
  $$ update public.invitations set status = 'expired' where phone_e164 = '+5215550200021' $$,
  'P0001', 'a pending invitation expires only after expires_at',
  'an invitation does not expire before expires_at'
);

-- A new invitation for the same company and phone marks a stale pending one expired. A
-- pending invitation of another company for that phone stays as it is.
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values
  (
    'ca000000-0000-4000-8000-000000000000',
    '+5215550200031',
    'Vencido',
    'seller',
    '0a000000-0000-4000-8000-000000000001',
    now() - interval '8 days',
    now() - interval '1 day'
  ),
  (
    'cb000000-0000-4000-8000-000000000000',
    '+5215550200031',
    'Vencido en B',
    'seller',
    '0b000000-0000-4000-8000-000000000001',
    now() - interval '8 days',
    now() - interval '1 day'
  );

set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200031', 'Vigente', 'seller') $$,
  'an owner invites a phone whose pending invitation went stale'
);
select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200011', 'De nuevo', 'seller') $$,
  'an owner invites again a phone whose invitation was revoked'
);

reset role;
select results_eq(
  $$ select display_name, status::text from public.invitations
     where phone_e164 = '+5215550200031' order by display_name $$,
  $$ values ('Vencido', 'expired'), ('Vencido en B', 'pending'), ('Vigente', 'pending') $$,
  'the stale pending invitation of the same company is expired and the new one is pending'
);
select results_eq(
  $$ select display_name, status::text from public.invitations
     where phone_e164 = '+5215550200011' order by display_name $$,
  $$ values ('De nuevo', 'pending'), ('Pendiente A', 'revoked') $$,
  're-inviting creates a new invitation and keeps the revoked one'
);

-- The Before User Created hook. `supabase test db` connects as `postgres`, which
-- cannot switch to `supabase_auth_admin` (Supabase reserves that membership), so these
-- tests check that role's privileges and call the hook as `postgres`. Signing in
-- through the local Auth API proves the call as `supabase_auth_admin` (T2).
select ok(
  has_function_privilege('supabase_auth_admin', 'private.before_user_created(jsonb)', 'execute')
    and has_schema_privilege('supabase_auth_admin', 'private', 'usage'),
  'supabase_auth_admin executes the hook'
);
select ok(
  not has_function_privilege('anon', 'private.before_user_created(jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'private.before_user_created(jsonb)', 'execute')
    and not has_function_privilege('service_role', 'private.before_user_created(jsonb)', 'execute')
    and not exists (
      select 1
      from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
      where p.oid = 'private.before_user_created(jsonb)'::regprocedure
        and acl.grantee = 0
    ),
  'no other role, and not PUBLIC, executes the hook'
);
select policy_roles_are('public', 'invitations', 'auth_hook_selects_pending_invitations',
  array['supabase_auth_admin'],
  'the hook''s policy applies only to supabase_auth_admin');
select policy_cmd_is('public', 'invitations', 'auth_hook_selects_pending_invitations',
  'select',
  'the hook''s policy only selects');
select is(
  private.before_user_created('{"user": {"phone": "5215550200021"}}'::jsonb),
  '{}'::jsonb,
  'the hook allows a phone with a pending, unexpired invitation'
);
select is(
  private.before_user_created('{"user": {"phone": "5215550200099"}}'::jsonb),
  jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Necesitas una invitación vigente para entrar. Pídela al dueño de tu empresa.'
  )),
  'the hook refuses an unknown phone with HTTP 403'
);
select is(
  private.before_user_created('{"user": {"phone": "5215550200031"}}'::jsonb),
  '{}'::jsonb,
  'the hook allows a phone with a pending invitation next to an expired one'
);

-- An invitation past expires_at that nothing has marked expired yet.
update public.invitations
set status = 'revoked'
where phone_e164 = '+5215550200021';
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values (
  'ca000000-0000-4000-8000-000000000000',
  '+5215550200041',
  'Sin reclamar',
  'seller',
  '0a000000-0000-4000-8000-000000000001',
  now() - interval '8 days',
  now() - interval '1 day'
);

select is(
  private.before_user_created('{"user": {"phone": "5215550200041"}}'::jsonb),
  private.before_user_created('{"user": {"phone": "5215550200099"}}'::jsonb),
  'the hook refuses an expired invitation with the same message'
);
select is(
  private.before_user_created('{"user": {"phone": "5215550200021"}}'::jsonb),
  private.before_user_created('{"user": {"phone": "5215550200099"}}'::jsonb),
  'the hook refuses a revoked invitation with the same message'
);
select is(
  private.before_user_created('{"user": {"email": "alguien@example.com", "phone": ""}}'::jsonb),
  private.before_user_created('{"user": {"phone": "5215550200099"}}'::jsonb),
  'the hook refuses an email sign-up with the same message'
);

-- An owner revokes only a seller's invitation that is still pending and unexpired: a
-- past-expiry invitation is expired, not revoked, and owner invitations belong to the
-- bootstrap script (S6, S7). Company A has an active owner, so the database refuses a
-- second owner invitation (below); this check of the policy itself skips that trigger
-- for one insert, inside this transaction.
alter table public.invitations disable trigger invitations_check_target;
insert into public.invitations (company_id, phone_e164, display_name, role, invited_by)
values ('ca000000-0000-4000-8000-000000000000', '+5215550200051', 'Socio A', 'owner', null);
alter table public.invitations enable trigger invitations_check_target;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty(
  $$ update public.invitations set status = 'revoked'
     where phone_e164 = '+5215550200041' returning id $$,
  'an owner cannot revoke an invitation past expires_at'
);
select is_empty(
  $$ update public.invitations set status = 'revoked'
     where phone_e164 = '+5215550200051' returning id $$,
  'an owner cannot revoke an owner invitation'
);
reset role;
select results_eq(
  $$ select status::text from public.invitations
     where phone_e164 in ('+5215550200041', '+5215550200051') order by phone_e164 $$,
  array['pending', 'pending'],
  'both invitations the owner tried to revoke are still pending'
);

-- Whoever inserts it, an invitation never gives a company a second owner, and never
-- goes to a phone that is already an active member of that company (S4, S6). Company A
-- has an active owner; company C has a pending owner invitation (+5215550200026).
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200061', 'Otro dueño A', 'owner') $$,
  'P0001', 'company_has_owner',
  'a company with an active owner gets no owner invitation for another phone'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('cc000000-0000-4000-8000-000000000000', '+5215550200062', 'Otra socia C', 'owner') $$,
  'P0001', 'company_has_pending_owner_invitation',
  'a company with a pending, unexpired owner invitation gets no second one'
);
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200001', 'Dueña A', 'owner') $$,
  'P0001', 'already_a_member',
  'the bootstrap script cannot invite a phone that is already an active member'
);

-- An owner invitation past expires_at no longer holds the owner place.
reset role;
insert into public.invitations (
  company_id, phone_e164, display_name, role, invited_by, created_at, expires_at
)
values (
  'cd000000-0000-4000-8000-000000000000', '+5215550200063', 'Vencido D', 'owner', null,
  now() - interval '8 days', now() - interval '1 day'
);
set local role service_role;
select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('cd000000-0000-4000-8000-000000000000', '+5215550200064', 'Nuevo D', 'owner') $$,
  'a stale owner invitation of another phone does not block a new owner invitation'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200002', 'Vendedor A', 'seller') $$,
  'P0001', 'already_a_member',
  'an owner cannot invite a phone that is already an active member of their company'
);
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('ca000000-0000-4000-8000-000000000000', '+5215550200001', 'Dueña A', 'seller') $$,
  '42501', 'new row violates row-level security policy for table "invitations"',
  'a seller inviting a member''s phone gets the policy refusal, which says nothing about members'
);
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.invitations (company_id, phone_e164, display_name, role)
     values ('cb000000-0000-4000-8000-000000000000', '+5215550200002', 'Vendedor A en B', 'seller') $$,
  'an owner still invites a phone that is a member of another company'
);

reset role;
select results_eq(
  $$ select
       (select count(*)::int from public.invitations
        where phone_e164 in ('+5215550200061', '+5215550200062')),
       (select count(*)::int from public.invitations
        where company_id = 'ca000000-0000-4000-8000-000000000000'
          and phone_e164 in ('+5215550200001', '+5215550200002')),
       (select array_agg(phone_e164 order by phone_e164) from public.invitations
        where company_id = 'cc000000-0000-4000-8000-000000000000') $$,
  $$ values (0, 2, array['+5215550200026']) $$,
  'the refused invitations add no row'
);

select * from finish();
rollback;
