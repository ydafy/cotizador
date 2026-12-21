import { describe, expect, test } from 'bun:test';

import { fakeClient, json, pageOf } from '@/shared/supabase/fake-postgrest';

import { loadSetupFacts } from './setup-api';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const MIX = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f';

const answer = (path: string) => {
  if (path === '/rest/v1/materials') {
    return json(200, [{ id: CEMENT, name: 'Cemento CPC 40' }]);
  }
  if (path === '/rest/v1/material_prices') {
    return json(200, [{ material_id: CEMENT, valid_from: '2026-12-01' }]);
  }
  if (path === '/rest/v1/mix_design_lines') {
    return json(200, [{ mix_design_id: MIX, material_id: CEMENT }]);
  }
  return json(200, [{ id: MIX, name: "f'c 250", archived_at: null }]);
};

describe('loadSetupFacts', () => {
  test("reads the company's materials, price dates, mix designs and their lines, and nothing else", async () => {
    const { client, requests } = fakeClient(({ path }) => answer(path));
    expect(await loadSetupFacts(client, COMPANY)).toEqual({
      ok: true,
      facts: {
        materials: [{ id: CEMENT, name: 'Cemento CPC 40' }],
        prices: [{ materialId: CEMENT, validFrom: '2026-12-01' }],
        mixDesigns: [{ id: MIX, name: "f'c 250", archivedAt: null }],
        lines: [{ mixDesignId: MIX, materialId: CEMENT }],
      },
    });
    expect(requests.map((r) => r.path).sort()).toEqual([
      '/rest/v1/material_prices',
      '/rest/v1/materials',
      '/rest/v1/mix_design_lines',
      '/rest/v1/mix_designs',
    ]);
    for (const request of requests) {
      expect(request.method).toBe('GET');
      expect(request.query.get('company_id')).toBe(`eq.${COMPANY}`);
    }
    // No price amount and no cost is read for the summary (S8).
    const prices = requests.find((r) => r.path === '/rest/v1/material_prices');
    expect(prices?.query.get('select')).toBe('material_id,valid_from');
    // A line's quantity is not needed to know which materials it uses.
    const lines = requests.find((r) => r.path === '/rest/v1/mix_design_lines');
    expect(lines?.query.get('select')).toBe('mix_design_id,material_id');
    const mixes = requests.find((r) => r.path === '/rest/v1/mix_designs');
    expect(mixes?.query.get('select')).toBe('id,name,archived_at');
  });

  test('reads every row past the 1,000-row cap, page by page', async () => {
    // 1,001 rows each: one more than PostgREST answers for a select.
    const tables: Record<string, unknown[]> = {
      materials: Array.from({ length: 1001 }, () => ({
        id: crypto.randomUUID(),
        name: 'Cemento CPC 40',
      })),
      material_prices: Array.from({ length: 1001 }, () => ({
        material_id: crypto.randomUUID(),
        valid_from: '2026-12-01',
      })),
      mix_designs: Array.from({ length: 1001 }, () => ({
        id: crypto.randomUUID(),
        name: "f'c 250",
        archived_at: null,
      })),
      mix_design_lines: Array.from({ length: 1001 }, () => ({
        mix_design_id: crypto.randomUUID(),
        material_id: crypto.randomUUID(),
      })),
    };
    const { client, requests } = fakeClient(({ path, query }) =>
      json(200, pageOf(tables[path.replace('/rest/v1/', '')] ?? [], query)),
    );
    const result = await loadSetupFacts(client, COMPANY);
    expect(result.ok && result.facts.materials.length).toBe(1001);
    expect(result.ok && result.facts.prices.length).toBe(1001);
    expect(result.ok && result.facts.mixDesigns.length).toBe(1001);
    expect(result.ok && result.facts.lines.length).toBe(1001);
    for (const table of Object.keys(tables)) {
      const pages = requests.filter((r) => r.path === `/rest/v1/${table}`);
      expect(pages.map((r) => r.query.get('offset'))).toEqual(['0', '1000']);
    }
  });

  test('a row the app cannot read is unknown, with a report', async () => {
    const { client } = fakeClient(({ path }) =>
      path === '/rest/v1/mix_designs'
        ? json(200, [{ id: 'not-a-uuid', name: "f'c 250", archived_at: null }])
        : answer(path),
    );
    expect(await loadSetupFacts(client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });

  test('a mix design without its name or a line the app cannot read is unknown', async () => {
    const unnamed = fakeClient(({ path }) =>
      path === '/rest/v1/mix_designs'
        ? json(200, [{ id: MIX, name: '', archived_at: null }])
        : answer(path),
    );
    expect(await loadSetupFacts(unnamed.client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
    const badLine = fakeClient(({ path }) =>
      path === '/rest/v1/mix_design_lines'
        ? json(200, [{ mix_design_id: MIX, material_id: 'not-a-uuid' }])
        : answer(path),
    );
    expect(await loadSetupFacts(badLine.client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });

  test('an RLS refusal is notAllowed, without a report', async () => {
    const { client } = fakeClient(({ path }) =>
      path === '/rest/v1/materials'
        ? json(403, {
            code: '42501',
            message: 'permission denied for table materials',
          })
        : answer(path),
    );
    expect(await loadSetupFacts(client, COMPANY)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
  });

  test('an unknown failure carries a report without the message', async () => {
    const { client } = fakeClient(({ path }) =>
      path === '/rest/v1/material_prices'
        ? json(500, { code: 'XX000', message: 'failed for Cemento' })
        : answer(path),
    );
    expect(await loadSetupFacts(client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 500, code: 'XX000' },
    });
  });
});
