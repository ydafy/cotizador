SET local check_function_bodies = off;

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
