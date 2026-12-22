import { describe, expect, test } from 'bun:test';

import { createAdminClient } from '@/shared/supabase/create-admin-client';

import { loadActiveMixDesigns } from './load-active-mix-designs';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';

// Invented mix designs, not partner data.
const row = (changes: object = {}) => ({
  id: crypto.randomUUID(),
  name: 'Losa 250',
  strength_kg_cm2: '250',
  slump_cm: '14',
  max_aggregate_size_mm: '20',
  archived_at: null,
  ...changes,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** The read against a fake Data API, with the requests it sent. */
const load = async (reply: (url: URL) => Response) => {
  const requests: URL[] = [];
  const client = createAdminClient(
    {
      supabaseUrl: 'http://127.0.0.1:1',
      supabasePublishableKey: 'test-placeholder-not-a-credential',
    },
    {
      fetch: async (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        requests.push(url);
        return reply(url);
      },
    },
  );
  return { result: await loadActiveMixDesigns(client, COMPANY), requests };
};

describe('loadActiveMixDesigns', () => {
  test("counts the company's mix designs in use, without their lines", async () => {
    const { result, requests } = await load(() => json(200, [row(), row()]));
    expect(result).toEqual({ ok: true, count: 2 });
    expect(requests.map((url) => url.pathname)).toEqual([
      '/rest/v1/mix_designs',
    ]);
    const query = requests[0]?.searchParams;
    expect(query?.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(query?.get('archived_at')).toBe('is.null');
    expect(query?.get('order')).toBe('id.asc');
  });

  test('0 is an answer', async () => {
    const { result } = await load(() => json(200, []));
    expect(result).toEqual({ ok: true, count: 0 });
  });

  test('counts past the 1,000-row cap, page by page', async () => {
    const rows = Array.from({ length: 1001 }, () => row());
    const { result, requests } = await load(({ searchParams }) => {
      const offset = Number(searchParams.get('offset') ?? 0);
      return json(200, rows.slice(offset, offset + 1000));
    });
    expect(result).toEqual({ ok: true, count: 1001 });
    expect(requests).toHaveLength(2);
  });

  test('a refusal is expected; anything else goes with a safe report', async () => {
    expect(
      (await load(() => json(403, { code: '42501', message: 'secret' })))
        .result,
    ).toEqual({ ok: false, error: 'notAllowed' });
    expect(
      (await load(() => json(400, { code: 'PGRST100', message: 'secret' })))
        .result,
    ).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 400, code: 'PGRST100' },
    });
  });

  test('rows it cannot read are a failure, never a count', async () => {
    expect((await load(() => json(200, [{ id: 'x' }]))).result).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });
});
