import type { Database } from '@cotizador/db-types';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The app's Supabase client, typed by the generated database types. */
export type AppSupabaseClient = SupabaseClient<Database>;
