import type { Database } from '@cotizador/db-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The app's Supabase client, typed by the generated database types. */
export type AppSupabaseClient = SupabaseClient<Database>;

/** A member's role in their company (public.company_role). */
export type CompanyRole = Database['public']['Enums']['company_role'];

/** An invitation's stored status (public.invitation_status). */
export type InvitationStatus = Database['public']['Enums']['invitation_status'];
