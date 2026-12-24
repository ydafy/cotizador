// The call lives in @cotizador/costs, which has no client of its own, so the
// panel's client proves the request that it sends.
import { describe, expect, test } from 'bun:test';

import { countActiveMixDesigns } from '@cotizador/costs/mix-designs-api';

import { createAdminClient } from '@/shared/supabase/create-admin-client';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';

const json = (status: number, body: unknown, headers: object = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
/** The Data API's answer to a count that asks for no rows. */
const counted = (total: string) =>
  json(200, [], { 'content-range': `*/${total}` });

/** The call against a fake Data API, with the requests it sent. */
const count = async (reply: () => Response) => {
  const requests: Request[] = [];
  const client = createAdminClient(
    {
      supabaseUrl: 'http://127.0.0.1:1',
      supabasePublishableKey: 'test-placeholder-not-a-credential',
    },
    {
      fetch: async (input, init) => {
        requests.push(new Request(input, init));
        return reply();
      },
    },
  );
  return { result: await countActiveMixDesigns(client, COMPANY), requests };
};

describe('countActiveMixDesigns', () => {
  test("asks the server for the count of the company's mix designs in use, and for no row", async () => {
    const { result, requests } = await count(() => counted('1001'));
    expect(result).toEqual({ ok: true, count: 1001 });
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.method).toBe('GET');
    expect(request?.headers.get('prefer')).toBe('count=exact');
    const url = new URL(request?.url ?? '');
    expect(url.pathname).toBe('/rest/v1/mix_designs');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      select: 'id',
      company_id: `eq.${COMPANY}`,
      archived_at: 'is.null',
      limit: '0',
    });
  });

  test('0 is an answer', async () => {
    expect((await count(() => counted('0'))).result).toEqual({
      ok: true,
      count: 0,
    });
  });

  test.each([
    ['no count header', () => json(200, [])],
    ['an unknown count', () => counted('*')],
    ['a count that is not one', () => counted('-1')],
  ])('%s is a failure, never a zero', async (_label, reply) => {
    expect((await count(reply)).result).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });

  test('a refusal is expected; anything else goes with a safe report', async () => {
    expect(
      (await count(() => json(403, { code: '42501', message: 'secret' })))
        .result,
    ).toEqual({ ok: false, error: 'notAllowed' });
    expect(
      (await count(() => json(400, { code: 'PGRST100', message: 'secret' })))
        .result,
    ).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 400, code: 'PGRST100' },
    });
  });
});
