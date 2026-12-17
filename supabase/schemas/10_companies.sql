-- Companies, roles and invitations (odd/tasks/companies-roles-invitations.md, L5).
--
-- A company has owners and sellers. The owner invites a seller by phone number, and
-- nobody gets an account without an invitation: the Before User Created hook below
-- refuses every other sign-up. After sign-in the user claims their invitation, which
-- becomes their membership. Every request reads permissions from the live memberships
-- table, so a removal applies on the next request, not when the token expires.
--
-- The invitation and membership rows are the history: nobody deletes them, each one
-- moves only forward through its states, and a trigger stamps who changed it and when.
-- There is no separate events table.
--
-- Tests per role: supabase/tests/database/companies.test.sql,
-- invitations.test.sql and memberships.test.sql.

-- The RLS helpers and the sign-up hook live here, in a schema the Data API does not
-- expose (`api.schemas` in supabase/config.jsonc), so no client calls them by URL.
create schema private;

grant usage on schema private to authenticated, supabase_auth_admin;

create type public.company_role as enum ('owner', 'seller');

create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');

create type public.membership_status as enum ('active', 'removed');

-- Companies. The bootstrap script (service_role) creates them; members read their own.
-- Rows are kept forever: every other table points to one.
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);

alter table public.companies enable row level security;

grant select on public.companies to authenticated;
grant insert, select on public.companies to service_role;

-- Invitations. An owner invites a seller of their company; the bootstrap script
-- (service_role) invites an owner, so `invited_by` is null for it. One pending
-- invitation per company and phone; a new invitation replaces nothing. Rows are kept
-- forever as history (S7).
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  -- E.164 with its leading plus. Supabase Auth stores phones without it.
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  display_name text not null check (btrim(display_name) <> ''),
  role public.company_role not null,
  status public.invitation_status not null default 'pending',
  -- Set by guard_invitation_change() when the insert leaves it null; see there.
  invited_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id),
  accepted_at timestamptz,
  revoked_by uuid references auth.users (id),
  revoked_at timestamptz,
  check ((status = 'accepted') = (accepted_at is not null)),
  check ((status = 'accepted') = (accepted_by is not null)),
  check ((status = 'revoked') = (revoked_at is not null)),
  check (status = 'revoked' or revoked_by is null)
);

create unique index invitations_company_id_phone_e164_idx
on public.invitations (company_id, phone_e164)
where status = 'pending';

-- claim_invitation() and the sign-up hook look invitations up by phone alone.
create index invitations_phone_e164_idx on public.invitations (phone_e164);

alter table public.invitations enable row level security;

-- An owner writes only these columns: the status, the stamps, the inviter and the
-- expiry come from defaults and triggers.
grant select on public.invitations to authenticated;
grant insert (company_id, phone_e164, display_name, role) on public.invitations to authenticated;
grant update (status) on public.invitations to authenticated;
grant insert, select on public.invitations to service_role;
-- The sign-up hook runs as supabase_auth_admin.
grant select on public.invitations to supabase_auth_admin;

-- Memberships. A row exists only from a claimed invitation. `user_id` restricts
-- deletes, so deleting an account never deletes history silently. Rows are kept
-- forever as history (S7).
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id),
  user_id uuid not null references auth.users (id) on delete restrict,
  role public.company_role not null,
  status public.membership_status not null default 'active',
  display_name text not null check (btrim(display_name) <> ''),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  invitation_id uuid not null references public.invitations (id),
  created_at timestamptz not null default now(),
  removed_by uuid references auth.users (id),
  removed_at timestamptz,
  check ((status = 'removed') = (removed_at is not null)),
  check (status = 'removed' or removed_by is null)
);

-- One active membership per user in v1. A deliberate exception to "a unique index on
-- company data includes company_id" (L5): a user belongs to one company, and the table
-- allows many later by dropping this index.
create unique index memberships_user_id_idx
on public.memberships (user_id)
where status = 'active';

-- One active owner per company for now: a second owner is a later product decision.
-- claim_invitation() and invitations_check_target refuse first with their own
-- messages; this index is the last guard, even for `postgres`.
create unique index memberships_company_id_role_idx
on public.memberships (company_id, role)
where role = 'owner' and status = 'active';

create index memberships_company_id_idx on public.memberships (company_id);

alter table public.memberships enable row level security;

grant select on public.memberships to authenticated;
grant update (status) on public.memberships to authenticated;
grant select on public.memberships to service_role;

-- The companies where the caller has an active membership with one of `roles`. RLS
-- policies call it as `company_id in (select private.company_ids_with_role(...))`, so
-- Postgres evaluates it once per statement. SECURITY DEFINER so it reads memberships
-- without going through their own policies.
create function private.company_ids_with_role(roles public.company_role[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and m.role = any (roles)
$$;

grant execute on function private.company_ids_with_role(public.company_role[]) to authenticated;

create policy members_select_their_company
on public.companies
for select
to authenticated
using (id in (select private.company_ids_with_role(array['owner', 'seller']::public.company_role[])));

create policy owners_select_company_invitations
on public.invitations
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

create policy owners_invite_sellers
on public.invitations
for insert
to authenticated
with check (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and role = 'seller'
  and invited_by = (select auth.uid())
);

-- An owner revokes only a seller's invitation that is still pending and unexpired. A
-- past-expiry invitation is expired, not revoked, and owner invitations come from the
-- bootstrap script, as an owner removes only sellers.
create policy owners_revoke_pending_invitations
on public.invitations
for update
to authenticated
using (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and status = 'pending'
  and role = 'seller'
  and expires_at > now()
)
with check (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and status = 'revoked'
);

create policy auth_hook_selects_pending_invitations
on public.invitations
for select
to supabase_auth_admin
using (status = 'pending');

create policy members_select_own_membership
on public.memberships
for select
to authenticated
using (user_id = (select auth.uid()));

create policy owners_select_company_memberships
on public.memberships
for select
to authenticated
using (company_id in (select private.company_ids_with_role(array['owner']::public.company_role[])));

-- An owner removes a seller of their company; an owner is never removed from the
-- client, so an owner never removes themselves.
create policy owners_remove_sellers
on public.memberships
for update
to authenticated
using (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and status = 'active'
  and role = 'seller'
  and user_id <> (select auth.uid())
)
with check (
  company_id in (select private.company_ids_with_role(array['owner']::public.company_role[]))
  and status = 'removed'
);

-- An invitation is created pending and moves only forward: to accepted (by
-- claim_invitation), to revoked (by an owner) or to expired (by the trigger below, once
-- past expires_at). Nothing else in the row changes. The trigger stamps the actor
-- (auth.uid()) and the time, whatever the statement sent.
--
-- On insert it fills `invited_by` with auth.uid() when the statement leaves it null: an
-- owner cannot send it (no column grant), so it is always the owner; the bootstrap
-- script (service_role) has no user, so it stays null. A column default would do the
-- same, but pg-delta adds a column whose default calls auth.uid() with a separate
-- `alter table ... add column`, which `bun run db:lint:migrations` rejects.
create function private.guard_invitation_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'an invitation is created pending';
    end if;
    new.invited_by := coalesce(new.invited_by, auth.uid());
    return new;
  end if;

  if (
    new.id, new.company_id, new.phone_e164, new.display_name, new.role,
    new.invited_by, new.created_at, new.expires_at
  ) is distinct from (
    old.id, old.company_id, old.phone_e164, old.display_name, old.role,
    old.invited_by, old.created_at, old.expires_at
  ) then
    raise exception 'only the status of an invitation changes';
  end if;

  new.accepted_by := old.accepted_by;
  new.accepted_at := old.accepted_at;
  new.revoked_by := old.revoked_by;
  new.revoked_at := old.revoked_at;

  if old.status <> 'pending' or new.status = 'pending' then
    raise exception 'an invitation moves only from pending to accepted, revoked or expired';
  elsif new.status = 'accepted' then
    new.accepted_by := auth.uid();
    -- The clock, not the start of the transaction: a claim that waited on its
    -- caller's lock can accept an invitation created after its transaction began.
    new.accepted_at := clock_timestamp();
  elsif new.status = 'revoked' then
    new.revoked_by := auth.uid();
    new.revoked_at := now();
  elsif old.expires_at > now() then
    raise exception 'a pending invitation expires only after expires_at';
  end if;

  return new;
end;
$$;

create trigger invitations_guard_change
before insert or update on public.invitations
for each row
execute function private.guard_invitation_change();

-- A new invitation for a company and phone marks that pair's pending invitation expired
-- once it is past expires_at, so the one-pending index lets the new one in. A pending
-- invitation that has not expired still blocks it: the owner revokes it first.
-- SECURITY DEFINER because the owner's own grants and policies allow only revoking.
create function private.expire_stale_pending_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.invitations
  set status = 'expired'
  where company_id = new.company_id
    and phone_e164 = new.phone_e164
    and status = 'pending'
    and expires_at <= now();
  return new;
end;
$$;

create trigger invitations_expire_stale_pending
before insert on public.invitations
for each row
execute function private.expire_stale_pending_invitation();

-- A new invitation never goes to a phone that is already an active member of the
-- company, and never gives a company a second owner (S4, S6). The app and the
-- bootstrap script check both first to show their own messages; this trigger holds
-- when two requests interleave. For an owner invitation it locks the company row
-- before it reads, as claim_invitation() does before it accepts one, so the two run
-- one at a time per company: whichever commits second sees the other.
-- `for no key update`, not `for update`: the foreign key checks of concurrent
-- inserts hold `for key share` on the company row, which `for update` would wait on
-- and deadlock with.
-- An AFTER trigger, so RLS has already refused a caller who may not invite: the
-- refusals here would otherwise tell any caller who is a member. SECURITY DEFINER to
-- read memberships and lock the company whatever the caller's grants.
create function private.check_invitation_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'owner' then
    perform 1
    from public.companies c
    where c.id = new.company_id
    for no key update;
  end if;

  if exists (
    select 1
    from public.memberships m
    where m.company_id = new.company_id
      and m.phone_e164 = new.phone_e164
      and m.status = 'active'
  ) then
    raise exception 'already_a_member';
  end if;

  if new.role = 'owner' then
    if exists (
      select 1
      from public.memberships m
      where m.company_id = new.company_id
        and m.role = 'owner'
        and m.status = 'active'
    ) then
      raise exception 'company_has_owner';
    end if;
    if exists (
      select 1
      from public.invitations i
      where i.company_id = new.company_id
        and i.id <> new.id
        and i.role = 'owner'
        and i.status = 'pending'
        and i.expires_at > now()
    ) then
      raise exception 'company_has_pending_owner_invitation';
    end if;
  end if;

  return null;
end;
$$;

create trigger invitations_check_target
after insert on public.invitations
for each row
execute function private.check_invitation_target();

-- A membership is created active and moves only to removed, once. Nothing else in the
-- row changes, so nobody changes their own role or company. Nobody removes their own
-- membership. The trigger stamps the actor (auth.uid()) and the time.
create function private.guard_membership_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'active' then
      raise exception 'a membership is created active';
    end if;
    return new;
  end if;

  if (
    new.id, new.company_id, new.user_id, new.role, new.display_name,
    new.phone_e164, new.invitation_id, new.created_at
  ) is distinct from (
    old.id, old.company_id, old.user_id, old.role, old.display_name,
    old.phone_e164, old.invitation_id, old.created_at
  ) then
    raise exception 'only the status of a membership changes';
  end if;

  if old.status <> 'active' or new.status <> 'removed' then
    raise exception 'a membership moves only from active to removed';
  end if;

  if old.user_id = auth.uid() then
    raise exception 'nobody removes their own membership';
  end if;

  new.removed_by := auth.uid();
  new.removed_at := now();
  return new;
end;
$$;

create trigger memberships_guard_change
before insert or update on public.memberships
for each row
execute function private.guard_membership_change();

-- Turns the caller's invitation into their membership, after sign-in. Idempotent: when
-- the caller already has an active membership it returns that one and changes nothing,
-- so a retry after a lost response is safe. Otherwise it takes the newest pending,
-- unexpired invitation for the caller's confirmed phone, creates the membership and
-- marks the invitation accepted, in one transaction. It takes no argument: the company
-- comes from the invitation for the caller's own phone, never from the caller.
-- An invitation created before the caller was removed from its company is not
-- claimable: only an invitation sent after the removal brings them back (S4, S6).
-- An owner invitation is not claimable once its company has an active owner. The
-- claim locks the company row before it checks, as invitations_check_target does, so
-- a claim and a new owner invitation of one company run one at a time.
-- Claims of one caller run one at a time: each takes a transaction lock for the caller
-- before it reads anything. Without it, two claims of a phone invited by two companies
-- could each lock a different invitation, and the second would fail on the
-- one-active-membership index instead of returning the first one's membership.
-- SECURITY DEFINER because no client inserts memberships; listed in the authenticated
-- allowlist of supabase/tests/database/security_definer_functions.test.sql.
create function public.claim_invitation()
returns public.memberships
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  caller_phone text;
  invitation public.invitations;
  membership public.memberships;
begin
  perform pg_advisory_xact_lock(
    hashtext('public.claim_invitation'),
    hashtext(caller::text)
  );

  select m.* into membership
  from public.memberships m
  where m.user_id = caller
    and m.status = 'active';
  if found then
    return membership;
  end if;

  -- Supabase Auth stores the phone without its leading plus.
  select '+' || u.phone into caller_phone
  from auth.users u
  where u.id = caller
    and u.phone_confirmed_at is not null
    and u.phone <> '';

  select i.* into invitation
  from public.invitations i
  where i.phone_e164 = caller_phone
    and i.status = 'pending'
    and i.expires_at > now()
    and not exists (
      select 1
      from public.memberships m
      where m.user_id = caller
        and m.company_id = i.company_id
        and m.status = 'removed'
        and m.removed_at > i.created_at
    )
  order by i.created_at desc, i.id desc
  limit 1
  for update;

  if not found then
    -- A concurrent call may have claimed it while this one waited on the row lock.
    select m.* into membership
    from public.memberships m
    where m.user_id = caller
      and m.status = 'active';
    if found then
      return membership;
    end if;
    raise exception 'no_pending_invitation';
  end if;

  if invitation.role = 'owner' then
    perform 1
    from public.companies c
    where c.id = invitation.company_id
    for no key update;
    -- The same answer as no invitation: the app has nothing else to offer.
    if exists (
      select 1
      from public.memberships m
      where m.company_id = invitation.company_id
        and m.role = 'owner'
        and m.status = 'active'
    ) then
      raise exception 'no_pending_invitation';
    end if;
  end if;

  update public.invitations
  set status = 'accepted'
  where id = invitation.id;

  insert into public.memberships (
    company_id, user_id, role, display_name, phone_e164, invitation_id
  )
  values (
    invitation.company_id,
    caller,
    invitation.role,
    invitation.display_name,
    invitation.phone_e164,
    invitation.id
  )
  returning * into membership;

  return membership;
end;
$$;

grant execute on function public.claim_invitation() to authenticated;

-- The Before User Created hook (enabled in supabase/config.jsonc). Allows a phone with a
-- pending, unexpired invitation; refuses everything else, an email sign-up included,
-- with HTTP 403 and one message, so a refusal says nothing about the number. Auth calls
-- it as supabase_auth_admin, which needs usage on `private`, select on invitations and
-- the auth_hook_selects_pending_invitations policy. No other role executes it.
create function private.before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  phone text := nullif(event -> 'user' ->> 'phone', '');
begin
  if phone is not null and exists (
    select 1
    from public.invitations i
    where i.phone_e164 = '+' || ltrim(phone, '+')
      and i.status = 'pending'
      and i.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object(
      'http_code', 403,
      'message', 'Necesitas una invitación vigente para entrar. Pídela al dueño de tu empresa.'
    )
  );
end;
$$;

grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
