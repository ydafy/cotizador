/**
 * Builds the app's Supabase client from plain parts, so Bun tests and the
 * sign-in harness use the same options as the app (src/shared/supabase/client.ts).
 * It imports nothing from React Native.
 */
import type { Database } from '@cotizador/db-types';
import { createClient } from '@supabase/supabase-js';

import type { KeyValueStore } from './encrypted-storage';
import { REQUEST_TIMEOUT_MESSAGE, REQUEST_TIMEOUT_MS } from './request-timeout';
import type { AppSupabaseClient } from './types';

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

// Named AbortError so PostgREST does not retry it; the message marks it as
// the app's timeout (request-timeout.ts).
const timeoutError = () =>
  Object.assign(new Error(REQUEST_TIMEOUT_MESSAGE), { name: 'AbortError' });

/**
 * A fetch that aborts a request with no answer after `ms` and fails with the
 * timeout error, instead of waiting forever. The caller's own signal still
 * aborts it, with the fetch's own error.
 */
export const withTimeout =
  (fetchImpl: FetchLike, ms: number): FetchLike =>
  async (input, init) => {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
    const outer = init?.signal;
    const forward = () => {
      controller.abort();
    };
    if (outer?.aborted) {
      controller.abort();
    } else {
      outer?.addEventListener('abort', forward, { once: true });
    }
    try {
      return await fetchImpl(input, { ...init, signal: controller.signal });
    } catch (error) {
      throw timedOut ? timeoutError() : error;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', forward);
    }
  };

export function createAppClient({
  url,
  key,
  storage,
  fetch: fetchImpl = (input, init) => fetch(input, init),
  timeoutMs = REQUEST_TIMEOUT_MS,
  autoRefreshToken = true,
}: {
  url: string;
  key: string;
  storage: KeyValueStore;
  fetch?: FetchLike;
  timeoutMs?: number;
  /** Off only in tests and the harness, which end before any refresh. */
  autoRefreshToken?: boolean;
}): AppSupabaseClient {
  return createClient<Database>(url, key, {
    auth: {
      storage,
      autoRefreshToken,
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
  });
}
