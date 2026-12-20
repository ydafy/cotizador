import { describe, expect, test } from 'bun:test';

import { createAppClient } from '@/shared/supabase/create-app-client';
import type { KeyValueStore } from '@/shared/supabase/encrypted-storage';

import { createSupabaseMixDesignCatalog } from './supabase-mix-design-catalog';

// Example ids and rows for the tests, not real company data.
const COMPANY = '1d1c2b3a-4f5e-4a7b-8c6d-9e8f7a6b5c4d';
const OTHER_COMPANY = '2e2d3c4b-5a6f-4b8c-9d7e-0f1a2b3c4d5e';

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

// The app's client with a fake server behind its fetch.
const fakeClient = (handle: () => Response) => {
  const paths: string[] = [];
  const client = createAppClient({
    url: 'http://127.0.0.1:54321',
    key: 'sb_publishable_test',
    storage: memoryStore(),
    autoRefreshToken: false,
    fetch: async (input) => {
      paths.push(
        new URL(input instanceof Request ? input.url : String(input)).pathname,
      );
      return handle();
    },
  });
  return { client, paths };
};

const outcome = (read: Promise<unknown>) =>
  read.then(
    () => 'resolved',
    () => 'rejected',
  );

describe('createSupabaseMixDesignCatalog', () => {
  test('lists the member’s company designs from mix_design_catalog()', async () => {
    const { client, paths } = fakeClient(() =>
      json(200, [
        {
          id: 'a',
          company_id: COMPANY,
          name: "f'c 250",
          strength_kg_cm2: '250.00',
          slump_cm: '12.50',
          max_aggregate_size_mm: '19.0',
        },
        {
          id: 'b',
          company_id: OTHER_COMPANY,
          name: "f'c 300",
          strength_kg_cm2: '300',
          slump_cm: '14',
          max_aggregate_size_mm: '19',
        },
      ]),
    );
    const catalog = createSupabaseMixDesignCatalog(client, COMPANY);
    expect(await catalog.listMixDesigns()).toEqual([
      {
        id: 'a',
        name: "f'c 250",
        strengthKgCm2: '250.00',
        slumpCm: '12.50',
        maxAggregateSizeMm: '19.0',
      },
    ]);
    expect(paths).toEqual(['/rest/v1/rpc/mix_design_catalog']);
  });

  test('rejects when the rpc answers an error, so the screen offers a retry', async () => {
    const { client } = fakeClient(() =>
      json(500, { code: 'XX000', message: 'boom', details: null, hint: null }),
    );
    const catalog = createSupabaseMixDesignCatalog(client, COMPANY);
    expect(await outcome(catalog.listMixDesigns())).toBe('rejected');
  });

  test('rejects when the server cannot be reached', async () => {
    const { client } = fakeClient(() => {
      throw new TypeError('Network request failed');
    });
    const catalog = createSupabaseMixDesignCatalog(client, COMPANY);
    expect(await outcome(catalog.listMixDesigns())).toBe('rejected');
  });

  test('rejects an answer that is not catalog rows', async () => {
    const { client } = fakeClient(() =>
      json(200, [{ id: 'a', company_id: COMPANY, name: 'x', slump_cm: 12.5 }]),
    );
    const catalog = createSupabaseMixDesignCatalog(client, COMPANY);
    expect(await outcome(catalog.listMixDesigns())).toBe('rejected');
  });
});
