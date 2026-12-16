DROP POLICY "owners_revoke_pending_invitations" ON "public"."invitations";

CREATE POLICY "owners_revoke_pending_invitations" ON "public"."invitations"
  FOR UPDATE
  TO "authenticated"
  USING
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'pending'::public.invitation_status) AND
    (ROLE = 'seller'::public.company_role) AND (expires_at > now())))
  WITH
    CHECK
    (((company_id IN ( SELECT private.company_ids_with_role(ARRAY['owner'::public.company_role]) AS company_ids_with_role)) AND (status = 'revoked'::public.invitation_status)));
