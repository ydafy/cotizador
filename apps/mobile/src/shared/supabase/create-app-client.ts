/**
 * Builds the app's Supabase client from plain parts, so Bun tests and the
 * sign-in harness use the same options as the app (src/shared/supabase/client.ts).
 * It imports nothing from React Native.
 */
import type { Database } from '@cotizador/db-types';
import { createClient } from '@supabase/supabase-js';

import type { KeyValueStore } from './encrypted-storage';
import type { AppSupabaseClient } from './types';

/** The longest the app waits for one request before it shows a failure with retry. */
export const REQUEST_TIMEOUT_MS = 15_000;

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

/**
 * A fetch that aborts a request with no answer after `ms`. A stalled request
 * then fails like a lost connection (HTTP status 0) instead of waiting forever.
 * The caller's own signal still aborts it.
 */
export const withTimeout =
  (fetchImpl: FetchLike, ms: number): FetchLike =>
  async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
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
