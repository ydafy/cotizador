import type { Database } from '@cotizador/db-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The generated database types, for an app that builds its own client. */
export type AppDatabase = Database;

/** The app's Supabase client, typed by the generated database types. */
export type AppSupabaseClient = SupabaseClient<Database>;

/** A member's role in their company (public.company_role). */
export type CompanyRole = Database['public']['Enums']['company_role'];

/** The environment an app build runs against, as both apps name it. */
export type AppEnv = 'local' | 'staging' | 'production';
