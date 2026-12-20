/**
 * For tests only: the app's Supabase client with a fake PostgREST behind its
 * fetch, so a test sees each request the app sends and answers it.
 */
import { createAppClient } from './create-app-client';
import type { KeyValueStore } from './encrypted-storage';

const URL_BASE = 'http://127.0.0.1:54321';

export interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Headers;
  body: unknown;
  rawBody: string | undefined;
}

/** A JSON response with this status and body. */
export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * The rows PostgREST answers for one select: the page `offset` and `limit`
 * ask for, never more than `max_rows` (supabase/config.jsonc), which cuts a
 * select without a range short with no error.
 */
export const pageOf = <T>(
  rows: readonly T[],
  query: URLSearchParams,
  maxRows = 1000,
): T[] => {
  const offset = Number(query.get('offset') ?? 0);
  const limit = Math.min(Number(query.get('limit') ?? maxRows), maxRows);
  return rows.slice(offset, offset + limit);
};

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
};

/** The client and the requests it sent, in order. */
export const fakeClient = (
  handle: (request: FakeRequest) => Response | Promise<Response>,
) => {
  const requests: FakeRequest[] = [];
  const client = createAppClient({
    url: URL_BASE,
    key: 'sb_publishable_test',
    storage: memoryStore(),
    autoRefreshToken: false,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const rawBody =
        typeof init?.body === 'string' && init.body !== ''
          ? init.body
          : undefined;
      const request: FakeRequest = {
        method: init?.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
        headers: new Headers(init?.headers),
        body: rawBody === undefined ? undefined : JSON.parse(rawBody),
        rawBody,
      };
      requests.push(request);
      return handle(request);
    },
  });
  return { client, requests };
};
