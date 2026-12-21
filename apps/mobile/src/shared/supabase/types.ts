import type { Database } from '@cotizador/db-types';

export type { AppSupabaseClient, CompanyRole } from '@cotizador/auth/types';

/** An invitation's stored status (public.invitation_status). */
export type InvitationStatus = Database['public']['Enums']['invitation_status'];
