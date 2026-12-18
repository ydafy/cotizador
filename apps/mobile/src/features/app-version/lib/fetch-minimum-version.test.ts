import { describe, expect, test } from 'bun:test';

import { createAppClient } from '@/shared/supabase/create-app-client';
import type { KeyValueStore } from '@/shared/supabase/encrypted-storage';

import { fetchMinimumVersion } from './fetch-minimum-version';

interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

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

// The app's client with a fake PostgREST behind its fetch.
const fakeClient = (handle: (request: FakeRequest) => Response) => {
  const requests: FakeRequest[] = [];
  const client = createAppClient({
    url: 'http://127.0.0.1:54321',
    key: 'sb_publishable_test',
    storage: memoryStore(),
    autoRefreshToken: false,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const request = {
        method: init?.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
      };
      requests.push(request);
      return handle(request);
    },
  });
  return { client, requests };
};

// What the promise rejects with, or a failure when it resolves.
const rejection = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    (value) => {
      throw new Error(`Expected a rejection, got ${JSON.stringify(value)}`);
    },
    (error: unknown) => error,
  );

describe('fetchMinimumVersion', () => {
  test("returns the minimum of the app's platform", async () => {
    for (const platform of ['android', 'ios']) {
      const { client, requests } = fakeClient(() =>
        json(200, [{ min_version: '1.2.0' }]),
      );
      expect(await fetchMinimumVersion(client, platform)).toBe('1.2.0');
      expect(requests).toHaveLength(1);
      expect(requests[0]?.method).toBe('GET');
      expect(requests[0]?.path).toBe('/rest/v1/app_versions');
      expect(requests[0]?.query.get('platform')).toBe(`eq.${platform}`);
      expect(requests[0]?.query.get('select')).toBe('min_version');
    }
  });

  test('returns null when the row sets no minimum', async () => {
    const { client } = fakeClient(() => json(200, [{ min_version: null }]));
    expect(await fetchMinimumVersion(client, 'android')).toBeNull();
  });

  test('returns null when the platform has no row', async () => {
    const { client } = fakeClient(() => json(200, []));
    expect(await fetchMinimumVersion(client, 'ios')).toBeNull();
  });

  test('returns null on another platform, without a request', async () => {
    for (const platform of ['web', 'windows', 'macos']) {
      const { client, requests } = fakeClient(() =>
        json(200, [{ min_version: '9.0.0' }]),
      );
      expect(await fetchMinimumVersion(client, platform)).toBeNull();
      expect(requests).toEqual([]);
    }
  });

  test('throws when Supabase answers with an error', async () => {
    const { client } = fakeClient(() =>
      json(500, { code: 'XX000', message: 'database unavailable' }),
    );
    const failure = await rejection(fetchMinimumVersion(client, 'android'));
    expect(failure instanceof Error && failure.message).toBe(
      'Could not read the minimum app version: database unavailable',
    );
  });

  test('throws on a row the app cannot read', async () => {
    const { client } = fakeClient(() => json(200, [{ min_version: 120 }]));
    expect(
      await rejection(fetchMinimumVersion(client, 'android')),
    ).toBeInstanceOf(Error);
  });
});
