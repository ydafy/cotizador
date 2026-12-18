-- public.app_versions per role (odd/tasks/min-app-version.md, S1 to S3): the minimum
-- supported app version per platform. The table is global, an exception to ADR 0003:
-- anon and every signed-in user read both rows, whatever their company, and no client
-- role writes it. A migration changes the minimum (docs/go-live.md).
begin;
select plan(37);

-- Fixture rows, so the test depends on no migration's value: one row per platform
-- with no minimum. The rollback at the end keeps the deployed minimums.
insert into public.app_versions (platform, min_version) values
  ('android', null),
  ('ios', null)
on conflict (platform) do update set min_version = excluded.min_version;

-- Fixtures, as in companies.test.sql: `ca…`/`cb…` are companies A and B, `0a…` users
-- of company A, `0b…` of company B, and `0c…` a user with no company.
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

-- Each read below expects the fixture rows: one per platform with no minimum.
create temp table expected_rows as
select * from (values ('android', null::text), ('ios', null::text)) as v (platform, min_version);
grant select on expected_rows to anon, authenticated;

-- Grants and RLS.
select table_privs_are('public', 'app_versions', 'anon', array['SELECT'],
  'anon only selects app_versions');
select table_privs_are('public', 'app_versions', 'authenticated', array['SELECT'],
  'authenticated only selects app_versions');
select table_privs_are('public', 'app_versions', 'service_role', array[]::text[],
  'service_role has no privilege on app_versions: a migration changes it');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.app_versions'::regclass),
  'app_versions has row level security on'
);

-- Shape (S1): one row per platform, and a minimum is major.minor.patch or null.
select col_is_pk('public', 'app_versions', 'platform', 'platform is the primary key');
select enum_has_labels('public', 'app_platform', array['android', 'ios'],
  'a platform is android or ios');
select lives_ok(
  $$ update public.app_versions set min_version = '1.20.3' where platform = 'android' $$,
  'a minimum is major.minor.patch'
);
select throws_ok(
  $$ update public.app_versions set min_version = '1.2' where platform = 'android' $$,
  '23514', null,
  'a minimum without its patch is refused'
);
select throws_ok(
  $$ update public.app_versions set min_version = 'v1.2.3' where platform = 'android' $$,
  '23514', null,
  'a minimum with a prefix is refused'
);
select throws_ok(
  $$ update public.app_versions set min_version = '01.2.3' where platform = 'android' $$,
  '23514', null,
  'a minimum with a leading zero is refused'
);
select throws_ok(
  $$ update public.app_versions set min_version = '1.2.3-beta' where platform = 'android' $$,
  '23514', null,
  'a minimum with a pre-release tag is refused'
);
select throws_ok(
  $$ insert into public.app_versions (platform, min_version) values ('android', null) $$,
  '23505', null,
  'a platform has one row'
);
update public.app_versions set min_version = null where platform = 'android';

-- Anonymous: the gate runs before sign-in.
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'anon reads the minimum of both platforms'
);
select throws_ok(
  $$ insert into public.app_versions (platform, min_version) values ('android', '9.9.9') $$,
  '42501', 'permission denied for table app_versions',
  'anon cannot insert a minimum'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'anon cannot change a minimum'
);
select throws_ok(
  $$ delete from public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'anon cannot delete a minimum'
);
select throws_ok(
  $$ truncate public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'anon cannot truncate app_versions'
);

-- Owner of company A.
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'an owner reads the minimum of both platforms'
);
select throws_ok(
  $$ insert into public.app_versions (platform, min_version) values ('android', '9.9.9') $$,
  '42501', 'permission denied for table app_versions',
  'an owner cannot insert a minimum'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'an owner cannot change a minimum'
);
select throws_ok(
  $$ delete from public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'an owner cannot delete a minimum'
);
select throws_ok(
  $$ truncate public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'an owner cannot truncate app_versions'
);

-- Seller of company A.
set local request.jwt.claims to '{"sub": "0a000000-0000-4000-8000-000000000002", "role": "authenticated"}';

select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'a seller reads the minimum of both platforms'
);
select throws_ok(
  $$ insert into public.app_versions (platform, min_version) values ('android', '9.9.9') $$,
  '42501', 'permission denied for table app_versions',
  'a seller cannot insert a minimum'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'a seller cannot change a minimum'
);
select throws_ok(
  $$ delete from public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'a seller cannot delete a minimum'
);
select throws_ok(
  $$ truncate public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'a seller cannot truncate app_versions'
);

-- Owner of company B, another company: the same global rows.
set local request.jwt.claims to '{"sub": "0b000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'a user of another company reads the same minimum of both platforms'
);
select throws_ok(
  $$ insert into public.app_versions (platform, min_version) values ('android', '9.9.9') $$,
  '42501', 'permission denied for table app_versions',
  'a user of another company cannot insert a minimum'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'a user of another company cannot change a minimum'
);
select throws_ok(
  $$ delete from public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'a user of another company cannot delete a minimum'
);
select throws_ok(
  $$ truncate public.app_versions $$,
  '42501', 'permission denied for table app_versions',
  'a user of another company cannot truncate app_versions'
);

-- A signed-in user without a membership, such as an invited seller before the claim.
set local request.jwt.claims to '{"sub": "0c000000-0000-4000-8000-000000000001", "role": "authenticated"}';

select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'a user without a membership reads the minimum of both platforms'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'a user without a membership cannot change a minimum'
);

-- The service role, which the bootstrap script uses, neither reads nor writes it.
reset role;
set local role service_role;
set local request.jwt.claims to '{"role": "service_role"}';

select throws_ok(
  'select platform from public.app_versions',
  '42501', 'permission denied for table app_versions',
  'service_role cannot read app_versions'
);
select throws_ok(
  $$ update public.app_versions set min_version = '9.9.9' $$,
  '42501', 'permission denied for table app_versions',
  'service_role cannot change a minimum'
);

-- A row nobody changed: every refusal above left both fixture rows as they were.
reset role;
select results_eq(
  'select platform::text, min_version from public.app_versions order by platform',
  'select platform, min_version from expected_rows order by platform',
  'the refused writes changed no row'
);

select * from finish();
rollback;
