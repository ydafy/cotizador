/**
 * The panel's Supabase client (odd/tasks/admin-auth.md, S1). It takes only
 * the public URL and publishable key of the build (src/shared/env.ts). The
 * session is kept in the browser's localStorage, supabase-js's default, and
 * refreshed while the tab is open. Every request gives up after the apps'
 * timeout, as in the mobile app (apps/mobile/src/shared/supabase/create-app-client.ts).
 */
import { withTimeout, type FetchLike } from '@cotizador/auth/fetch-timeout';
import { REQUEST_TIMEOUT_MS } from '@cotizador/auth/request-timeout';
import type { AppDatabase, AppSupabaseClient } from '@cotizador/auth/types';
import { createClient } from '@supabase/supabase-js';

import type { Env } from '../env';

export function createAdminClient(
  env: Pick<Env, 'supabaseUrl' | 'supabasePublishableKey'>,
  {
    fetch: fetchImpl = (input, init) => fetch(input, init),
    timeoutMs = REQUEST_TIMEOUT_MS,
  }: { fetch?: FetchLike; timeoutMs?: number } = {},
): AppSupabaseClient {
  return createClient<AppDatabase>(
    env.supabaseUrl,
    env.supabasePublishableKey,
    {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        // Sign-in is by phone code only; no session ever comes in a URL.
        detectSessionInUrl: false,
      },
      global: {
        // Bun's types add fetch.preconnect to `typeof fetch`; supabase-js never calls it.
        fetch: Object.assign(withTimeout(fetchImpl, timeoutMs), {
          preconnect: () => undefined,
        }),
      },
    },
  );
}
