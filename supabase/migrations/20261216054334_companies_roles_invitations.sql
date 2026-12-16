SET local check_function_bodies = off;

CREATE SCHEMA "private";

CREATE TABLE "public"."companies" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"       text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "companies_name_check" CHECK ((btrim(name) <> ''::text)),
  CONSTRAINT "companies_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."companies"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."companies" FROM "anon";

CREATE TABLE "public"."invitations" (
  "id"           uuid NOT NULL DEFAULT gen_random_uuid(),
  "company_id"   uuid NOT NULL,
  "phone_e164"   text NOT NULL,
  "display_name" text NOT NULL,
  CONSTRAINT "invitations_display_name_check" CHECK ((btrim(display_name) <> ''::text)),
  CONSTRAINT "invitations_phone_e164_check" CHECK ((phone_e164 ~ '^\+[1-9][0-9]{7,14}$'::text)),
  CONSTRAINT "invitations_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."invitations"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."invitations" FROM "anon";

CREATE TABLE "public"."memberships" (
  "id"         uuid NOT NULL DEFAULT gen_random_uuid(),
  "company_id" uuid NOT NULL,
  "user_id"    uuid NOT NULL,
  CONSTRAINT "memberships_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."memberships"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."memberships" FROM "anon";

CREATE TYPE "public"."company_role" AS ENUM (
  'owner',
  'seller'
);

ALTER TABLE "public"."invitations"
  ADD COLUMN "role" public.company_role NOT NULL;

ALTER TABLE "public"."memberships"
  ADD COLUMN "role" public.company_role NOT NULL;

CREATE TYPE "public"."invitation_status" AS ENUM (
  'pending',
  'accepted',
  'revoked',
  'expired'
);

ALTER TABLE "public"."invitations"
  ADD COLUMN "status" public.invitation_status NOT NULL DEFAULT 'pending'::public.invitation_status;

ALTER TABLE "public"."invitations"
  ADD COLUMN "invited_by" uuid;

ALTER TABLE "public"."invitations"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."invitations"
  ADD COLUMN "expires_at" timestamp WITH time zone NOT NULL DEFAULT (now() + '7 days'::interval);

ALTER TABLE "public"."invitations"
  ADD COLUMN "accepted_by" uuid;

ALTER TABLE "public"."invitations"
  ADD COLUMN "accepted_at" timestamp WITH time zone;

ALTER TABLE "public"."invitations"
  ADD COLUMN "revoked_by" uuid;

ALTER TABLE "public"."invitations"
  ADD COLUMN "revoked_at" timestamp WITH time zone;

CREATE TYPE "public"."membership_status" AS ENUM (
  'active',
  'removed'
);

ALTER TABLE "public"."memberships"
  ADD COLUMN "status" public.membership_status NOT NULL DEFAULT 'active'::public.membership_status;

ALTER TABLE "public"."memberships"
  ADD COLUMN "display_name" text NOT NULL;

ALTER TABLE "public"."memberships"
  ADD COLUMN "phone_e164" text NOT NULL;

ALTER TABLE "public"."memberships"
  ADD COLUMN "invitation_id" uuid NOT NULL;

ALTER TABLE "public"."memberships"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."memberships"
  ADD COLUMN "removed_by" uuid;

ALTER TABLE "public"."memberships"
  ADD COLUMN "removed_at" timestamp WITH time zone;

CREATE OR REPLACE FUNCTION private.before_user_created (
  event jsonb
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.company_ids_with_role (
  roles public.company_role[]
)
  RETURNS SETOF uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select m.company_id
  from public.memberships m
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and m.role = any (roles)
$function$;

CREATE OR REPLACE FUNCTION private.expire_stale_pending_invitation()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  update public.invitations
  set status = 'expired'
  where company_id = new.company_id
    and phone_e164 = new.phone_e164
    and status = 'pending'
    and expires_at <= now();
  return new;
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
    new.accepted_at := now();
  elsif new.status = 'revoked' then
    new.revoked_by := auth.uid();
    new.revoked_at := now();
  elsif old.expires_at > now() then
    raise exception 'a pending invitation expires only after expires_at';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.guard_membership_change()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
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

REVOKE ALL ON FUNCTION "public"."claim_invitation"() FROM PUBLIC, "anon", "service_role";

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_accepted_by_fkey" FOREIGN KEY (accepted_by) REFERENCES auth.users(id);

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_check1" CHECK (((status = 'accepted'::public.invitation_status) = (accepted_by IS NOT NULL)));

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_check2" CHECK (((status = 'revoked'::public.invitation_status) = (revoked_at IS NOT NULL)));

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_check3" CHECK (((status = 'revoked'::public.invitation_status) OR (revoked_by IS NULL)));

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_check" CHECK (((status = 'accepted'::public.invitation_status) = (accepted_at IS NOT NULL)));

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_invited_by_fkey" FOREIGN KEY (invited_by) REFERENCES auth.users(id);

ALTER TABLE "public"."invitations"
  ADD CONSTRAINT "invitations_revoked_by_fkey" FOREIGN KEY (revoked_by) REFERENCES auth.users(id);

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_check1" CHECK (((status = 'removed'::public.membership_status) OR (removed_by IS NULL)));

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_check" CHECK (((status = 'removed'::public.membership_status) = (removed_at IS NOT NULL)));

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_company_id_fkey" FOREIGN KEY (company_id) REFERENCES public.companies(id);

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_display_name_check" CHECK ((btrim(display_name) <> ''::text));

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_invitation_id_fkey" FOREIGN KEY (invitation_id) REFERENCES public.invitations(id);

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_phone_e164_check" CHECK ((phone_e164 ~ '^\+[1-9][0-9]{7,14}$'::text));

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_removed_by_fkey" FOREIGN KEY (removed_by) REFERENCES auth.users(id);

ALTER TABLE "public"."memberships"
  ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX invitations_company_id_phone_e164_idx ON public.invitations USING btree (company_id, phone_e164)
  WHERE (status = 'pending'::public.invitation_status);

CREATE INDEX invitations_phone_e164_idx ON public.invitations USING btree (phone_e164);

CREATE INDEX memberships_company_id_idx ON public.memberships USING btree (company_id);

CREATE UNIQUE INDEX memberships_user_id_idx ON public.memberships USING btree (user_id)
  WHERE (status = 'active'::public.membership_status);

CREATE TRIGGER invitations_expire_stale_pending
  BEFORE INSERT ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.expire_stale_pending_invitation();

CREATE TRIGGER invitations_guard_change
  BEFORE INSERT OR UPDATE ON public.invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_invitation_change();

CREATE TRIGGER memberships_guard_change
  BEFORE INSERT OR UPDATE ON public.memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_membership_change();

CREATE POLICY "members_select_their_company" ON "public"."companies"
  FOR SELECT
  TO "authenticated"
  USING ((id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role, 'seller'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "auth_hook_selects_pending_invitations" ON "public"."invitations"
  FOR SELECT
  TO "supabase_auth_admin"
  USING ((status = 'pending'::public.invitation_status));

CREATE POLICY "owners_invite_sellers" ON "public"."invitations"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (role = 'seller'::public.company_role) AND
    (invited_by = ( SELECT auth.uid() AS uid))));

CREATE POLICY "owners_revoke_pending_invitations" ON "public"."invitations"
  FOR UPDATE
  TO "authenticated"
  USING (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'pending'::public.invitation_status)))
  WITH
    CHECK
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'revoked'::public.invitation_status)));

CREATE POLICY "owners_select_company_invitations" ON "public"."invitations"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

CREATE POLICY "members_select_own_membership" ON "public"."memberships"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "owners_remove_sellers" ON "public"."memberships"
  FOR UPDATE
  TO "authenticated"
  USING
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'active'::public.membership_status) AND
    (ROLE = 'seller'::public.company_role) AND (user_id <> ( SELECT auth.uid() AS uid))))
  WITH
    CHECK
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'removed'::public.membership_status)));

CREATE POLICY "owners_select_company_memberships" ON "public"."memberships"
  FOR SELECT
  TO "authenticated"
  USING ((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)));

REVOKE ALL ON FUNCTION "private"."before_user_created"(jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."before_user_created"(jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."before_user_created"(jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."before_user_created"(jsonb) TO "supabase_auth_admin";

REVOKE ALL ON FUNCTION "private"."company_ids_with_role"(public.company_role[]) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."company_ids_with_role"(public.company_role[]) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."company_ids_with_role"(public.company_role[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."company_ids_with_role"(public.company_role[]) TO "postgres";

REVOKE ALL ON FUNCTION "private"."expire_stale_pending_invitation"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."expire_stale_pending_invitation"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."expire_stale_pending_invitation"() TO "postgres";

REVOKE ALL ON FUNCTION "private"."guard_invitation_change"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."guard_invitation_change"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."guard_invitation_change"() TO "postgres";

REVOKE ALL ON FUNCTION "private"."guard_membership_change"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."guard_membership_change"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."guard_membership_change"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_invitation"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."claim_invitation"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_invitation"() TO "postgres";

GRANT USAGE ON SCHEMA "private" TO "authenticated", "supabase_auth_admin";

REVOKE ALL ON TABLE "public"."companies" FROM "authenticated";

GRANT SELECT ON TABLE "public"."companies" TO "authenticated";

REVOKE ALL ON TABLE "public"."companies" FROM "service_role";

GRANT INSERT, SELECT ON TABLE "public"."companies" TO "service_role";

REVOKE ALL ON TABLE "public"."invitations" FROM "authenticated";

REVOKE ALL ("company_id") ON TABLE "public"."invitations" FROM "authenticated";

GRANT INSERT ("company_id") ON TABLE "public"."invitations" TO "authenticated";

REVOKE ALL ("display_name") ON TABLE "public"."invitations" FROM "authenticated";

GRANT INSERT ("display_name") ON TABLE "public"."invitations" TO "authenticated";

REVOKE ALL ("phone_e164") ON TABLE "public"."invitations" FROM "authenticated";

GRANT INSERT ("phone_e164") ON TABLE "public"."invitations" TO "authenticated";

REVOKE ALL ("role") ON TABLE "public"."invitations" FROM "authenticated";

GRANT INSERT ("role") ON TABLE "public"."invitations" TO "authenticated";

REVOKE ALL ("status") ON TABLE "public"."invitations" FROM "authenticated";

GRANT UPDATE ("status") ON TABLE "public"."invitations" TO "authenticated";

GRANT SELECT ON TABLE "public"."invitations" TO "authenticated";

REVOKE ALL ON TABLE "public"."invitations" FROM "service_role";

GRANT INSERT, SELECT ON TABLE "public"."invitations" TO "service_role";

GRANT SELECT ON TABLE "public"."invitations" TO "supabase_auth_admin";

REVOKE ALL ON TABLE "public"."memberships" FROM "authenticated";

REVOKE ALL ("status") ON TABLE "public"."memberships" FROM "authenticated";

GRANT UPDATE ("status") ON TABLE "public"."memberships" TO "authenticated";

GRANT SELECT ON TABLE "public"."memberships" TO "authenticated";

REVOKE ALL ON TABLE "public"."memberships" FROM "service_role";

GRANT SELECT ON TABLE "public"."memberships" TO "service_role";
