SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.check_invitation_target()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.guard_invitation_change()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.claim_invitation()
  RETURNS public.memberships
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

-- The CLI runs this file in one transaction, so CONCURRENTLY is impossible, and
-- memberships holds a handful of rows (production does not exist yet).
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX memberships_company_id_role_idx ON public.memberships USING btree (company_id, ROLE)
  WHERE ((ROLE = 'owner'::public.company_role) AND (status = 'active'::public.membership_status));

CREATE TRIGGER invitations_check_target
  AFTER INSERT ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.check_invitation_target();

REVOKE ALL ON FUNCTION "private"."check_invitation_target"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."check_invitation_target"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."check_invitation_target"() TO "postgres";
