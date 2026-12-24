import { describe, expect, test } from 'bun:test';

import type { MixDesignFailureReport } from '@cotizador/costs/mix-design-error';

import { createAdminClient } from '@/shared/supabase/create-admin-client';

import { archiveMixDesign } from './archive-mix-design';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const MIX = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

// An invented mix design, not partner data.
const row = (archivedAt: string | null) => ({
  id: MIX,
  name: 'Losa 250',
  strength_kg_cm2: '250',
  slump_cm: '12',
  max_aggregate_size_mm: '19',
  archived_at: archivedAt,
});
const AT = '2026-12-22T15:00:00+00:00';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const lost = () => {
  throw new TypeError('Failed to fetch');
};

/**
 * The save against a fake Data API: what the update answers, and the mix
 * design a later read finds, or `lost`.
 */
const run = async (
  archived: boolean,
  update: () => Response,
  readBack: () => Response = () => json(500, {}),
) => {
  const requests: { method: string; url: URL; body: unknown }[] = [];
  const reports: (MixDesignFailureReport | undefined)[] = [];
  const client = createAdminClient(
    {
      supabaseUrl: 'http://127.0.0.1:1',
      supabasePublishableKey: 'test-placeholder-not-a-credential',
    },
    {
      fetch: async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const method = init?.method ?? 'GET';
        requests.push({
          method,
          url,
          body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
        });
        if (method === 'PATCH') {
          return update();
        }
        return url.pathname.endsWith('/mix_designs')
          ? readBack()
          : json(200, []);
      },
    },
  );
  const result = await archiveMixDesign(
    {
      client,
      companyId: COMPANY,
      report: (report) => {
        reports.push(report);
      },
    },
    MIX,
    archived,
  );
  return { result, requests, reports: reports.filter(Boolean) };
};

describe('archiveMixDesign', () => {
  test('one update of that mix design, with nothing read after it', async () => {
    const { result, requests } = await run(true, () => json(200, [row(AT)]));
    expect(result).toMatchObject({ ok: true, mix: { archivedAt: AT } });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url.searchParams.get('id')).toBe(`eq.${MIX}`);
    expect(requests[0]?.url.searchParams.get('company_id')).toBe(
      `eq.${COMPANY}`,
    );
  });

  test('a restore sends no archive time', async () => {
    const { result, requests } = await run(false, () => json(200, [row(null)]));
    expect(result).toMatchObject({ ok: true, mix: { archivedAt: null } });
    expect(requests[0]?.body).toEqual({ archived_at: null });
  });

  test.each([
    [true, AT],
    [false, null],
  ])(
    'with no answer and the wanted state in the read it is saved: %p',
    async (archived, archivedAt) => {
      const { result } = await run(archived, lost, () =>
        json(200, [row(archivedAt)]),
      );
      expect(result).toMatchObject({ ok: true, mix: { archivedAt } });
    },
  );

  test('with no answer and the old state in the read it is not saved', async () => {
    const { result } = await run(true, lost, () => json(200, [row(null)]));
    expect(result).toEqual({ ok: false, error: 'network' });
  });

  test.each<[string, number, () => Response]>([
    ['a gateway error', 502, () => new Response('<html>', { status: 502 })],
    ['no row it can read', 200, () => json(200, [{ id: MIX }])],
  ])(
    'with %s, the mix design says what happened',
    async (_label, status, update) => {
      const arrived = await run(true, update, () => json(200, [row(AT)]));
      expect(arrived.result).toMatchObject({ ok: true, mix: { id: MIX } });
      expect(arrived.reports).toEqual([{ step: 'archive', status }]);
      const did = await run(true, update, () => json(200, [row(null)]));
      expect(did.result).toEqual({ ok: false, error: 'unclear' });
      const either = await run(true, update, () => json(400, {}));
      expect(either.result).toEqual({ ok: false, error: 'unconfirmed' });
    },
  );

  test('with no answer to either, nobody knows', async () => {
    const { result, reports } = await run(true, lost, () =>
      json(400, { code: 'PGRST100', message: 'secret' }),
    );
    expect(result).toEqual({ ok: false, error: 'unconfirmed' });
    expect(reports).toEqual([
      { step: 'loadOne', status: 400, code: 'PGRST100' },
    ]);
  });

  test('a refusal is told as it is, without a read', async () => {
    const { result, requests, reports } = await run(true, () =>
      json(403, { code: '42501', message: 'secret' }),
    );
    expect(result).toEqual({ ok: false, error: 'notAllowed' });
    expect(requests).toHaveLength(1);
    expect(reports).toEqual([]);
  });

  test('an unexpected failure goes with its safe report', async () => {
    const { result, reports } = await run(true, () =>
      json(400, { code: '22P02', message: 'secret' }),
    );
    expect(result).toEqual({ ok: false, error: 'unknown' });
    expect(reports).toEqual([{ step: 'archive', status: 400, code: '22P02' }]);
  });
});
