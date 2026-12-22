import { describe, expect, test } from 'bun:test';

import { mixDesignInput } from '@cotizador/contracts/mix-designs';

import { fakeClient, json, pageOf } from '@/shared/supabase/fake-postgrest';

import {
  loadMixDesign,
  loadMixDesigns,
  loadMixMaterials,
  saveMixDesign,
  setMixDesignArchived,
} from '@cotizador/costs/mix-designs-api';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const MIX = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const LINE = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';

// Example rows from the artboard 01-listas-y-detalle, not partner data.
const mixRow = {
  id: MIX,
  name: "f'c 250 · Rev. 10 · TMA 19",
  strength_kg_cm2: '250',
  slump_cm: '10',
  max_aggregate_size_mm: '19',
  archived_at: null,
};
const lineRow = {
  id: LINE,
  mix_design_id: MIX,
  material_id: CEMENT,
  quantity_per_m3: '330.5',
};
const materialRow = {
  id: CEMENT,
  name: 'Cemento CPC 30R',
  kind: 'cement',
  quantity_unit: 'kg',
};
const priceRow = { material_id: CEMENT, valid_from: '2026-12-01' };

// 1,001 copies of a row with a fresh uuid in `key`: one more than PostgREST
// answers for a select.
const many = <T extends object>(row: T, key: keyof T) =>
  Array.from({ length: 1001 }, () => ({
    ...row,
    [key]: crypto.randomUUID(),
  }));

const byTable = (rows: Record<string, unknown>) =>
  fakeClient(({ path }) => json(200, rows[path.replace('/rest/v1/', '')]));

const input = mixDesignInput.parse({
  name: ' Mezcla nueva ',
  strength_kg_cm2: '250',
  slump_cm: '12.5',
  max_aggregate_size_mm: '9.5',
  lines: [
    { material_id: CEMENT, quantity_per_m3: '330.125', quantity_unit: 'kg' },
  ],
});

describe('loadMixDesigns', () => {
  test("reads the company's mix designs, their lines, materials and price dates", async () => {
    const { client, requests } = byTable({
      mix_designs: [mixRow],
      mix_design_lines: [lineRow],
      materials: [materialRow],
      material_prices: [priceRow],
    });
    expect(await loadMixDesigns(client, COMPANY)).toEqual({
      ok: true,
      mixes: [
        {
          id: MIX,
          name: "f'c 250 · Rev. 10 · TMA 19",
          strengthKgCm2: '250',
          slumpCm: '10',
          maxAggregateSizeMm: '19',
          archivedAt: null,
        },
      ],
      lines: [
        {
          id: LINE,
          mixDesignId: MIX,
          materialId: CEMENT,
          quantityPerM3: '330.5',
        },
      ],
      materials: [
        {
          id: CEMENT,
          name: 'Cemento CPC 30R',
          kind: 'cement',
          quantityUnit: 'kg',
        },
      ],
      prices: [{ materialId: CEMENT, validFrom: '2026-12-01' }],
    });
    for (const table of [
      'mix_designs',
      'mix_design_lines',
      'materials',
      'material_prices',
    ]) {
      const request = requests.find((r) => r.path === `/rest/v1/${table}`);
      expect(request?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    }
    // Exact numbers come back as text (ADR 0004), never as a JSON number.
    expect(
      requests
        .find((r) => r.path === '/rest/v1/mix_design_lines')
        ?.query.get('select'),
    ).toContain('quantity_per_m3::text');
    expect(
      requests
        .find((r) => r.path === '/rest/v1/mix_designs')
        ?.query.get('select'),
    ).toContain('slump_cm::text');
    // The current price is picked on the device, never by the UTC view.
    expect(
      requests.some((r) => r.path === '/rest/v1/current_material_prices'),
    ).toBe(false);
  });

  test('reads every row of the four tables past the 1,000-row cap, page by page', async () => {
    const tables: Record<string, unknown[]> = {
      mix_designs: many(mixRow, 'id'),
      mix_design_lines: many(lineRow, 'id'),
      materials: many(materialRow, 'id'),
      material_prices: many(priceRow, 'material_id'),
    };
    const { client, requests } = fakeClient(({ path, query }) =>
      json(200, pageOf(tables[path.replace('/rest/v1/', '')] ?? [], query)),
    );
    const result = await loadMixDesigns(client, COMPANY);
    expect(result.ok && result.mixes.length).toBe(1001);
    expect(result.ok && result.lines.length).toBe(1001);
    expect(result.ok && result.materials.length).toBe(1001);
    expect(result.ok && result.prices.length).toBe(1001);
    for (const table of Object.keys(tables)) {
      const pages = requests.filter((r) => r.path === `/rest/v1/${table}`);
      expect(pages.map((r) => r.query.get('offset'))).toEqual(['0', '1000']);
    }
  });

  test('a row the app cannot read is unknown, with a report', async () => {
    const { client } = byTable({
      mix_designs: [{ ...mixRow, id: 'nope' }],
      mix_design_lines: [],
      materials: [],
      material_prices: [],
    });
    expect(await loadMixDesigns(client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });
});

describe('loadMixDesign', () => {
  test('reads one mix design, its lines, and every material of the company', async () => {
    const { client, requests } = byTable({
      mix_designs: [mixRow],
      mix_design_lines: [lineRow],
      materials: [materialRow],
      material_prices: [priceRow],
    });
    expect(await loadMixDesign(client, COMPANY, MIX)).toMatchObject({
      ok: true,
      mix: { id: MIX },
      lines: [{ id: LINE }],
      materials: [{ id: CEMENT }],
      prices: [{ materialId: CEMENT }],
    });
    const mix = requests.find((r) => r.path === '/rest/v1/mix_designs');
    expect(mix?.query.get('id')).toBe(`eq.${MIX}`);
    expect(mix?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    const lines = requests.find((r) => r.path === '/rest/v1/mix_design_lines');
    expect(lines?.query.get('mix_design_id')).toBe(`eq.${MIX}`);
  });

  test('a line whose material came after the materials read is kept: the materials are read again', async () => {
    // Another session added sand and its line while the first materials read
    // was running; materials are never deleted, so a second read has it.
    const SAND = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    const sandRow = {
      ...materialRow,
      id: SAND,
      name: 'Arena',
      kind: 'aggregate',
    };
    const sandLine = { ...lineRow, id: crypto.randomUUID(), material_id: SAND };
    let materialReads = 0;
    const { client } = fakeClient(({ path }) => {
      const table = path.replace('/rest/v1/', '');
      if (table === 'materials') {
        materialReads += 1;
        return json(
          200,
          materialReads === 1 ? [materialRow] : [materialRow, sandRow],
        );
      }
      return json(
        200,
        {
          mix_designs: [mixRow],
          mix_design_lines: [lineRow, sandLine],
          material_prices: [priceRow],
        }[table],
      );
    });
    const result = await loadMixDesign(client, COMPANY, MIX);
    expect(result).toMatchObject({
      ok: true,
      lines: [{ materialId: CEMENT }, { materialId: SAND }],
      materials: [{ id: CEMENT }, { id: SAND }],
    });
    expect(materialReads).toBe(2);
  });

  test('a line whose material is still not read is refused, never dropped', async () => {
    const { client } = byTable({
      mix_designs: [mixRow],
      mix_design_lines: [
        lineRow,
        {
          ...lineRow,
          id: crypto.randomUUID(),
          material_id: crypto.randomUUID(),
        },
      ],
      materials: [materialRow],
      material_prices: [priceRow],
    });
    // A form without that line would delete it on save.
    expect(await loadMixDesign(client, COMPANY, MIX)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'loadOne' },
    });
  });

  test('a mix design RLS hides or that does not exist is notFound', async () => {
    const { client } = fakeClient(() => json(200, []));
    expect(await loadMixDesign(client, COMPANY, MIX)).toEqual({
      ok: false,
      error: 'notFound',
    });
  });
});

describe('loadMixMaterials', () => {
  test("reads the company's materials and price dates for a new mix design", async () => {
    const { client, requests } = byTable({
      materials: [materialRow],
      material_prices: [priceRow],
    });
    expect(await loadMixMaterials(client, COMPANY)).toEqual({
      ok: true,
      materials: [
        {
          id: CEMENT,
          name: 'Cemento CPC 30R',
          kind: 'cement',
          quantityUnit: 'kg',
        },
      ],
      prices: [{ materialId: CEMENT, validFrom: '2026-12-01' }],
    });
    expect(requests.map((r) => r.path).sort()).toEqual([
      '/rest/v1/material_prices',
      '/rest/v1/materials',
    ]);
  });
});

describe('saveMixDesign', () => {
  test('creates through save_mix_design in one call, with exact numbers as text', async () => {
    const { client, requests } = fakeClient(() => json(200, MIX));
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: true,
      id: MIX,
    });
    expect(requests).toHaveLength(1);
    const call = requests[0];
    expect(call?.method).toBe('POST');
    expect(call?.path).toBe('/rest/v1/rpc/save_mix_design');
    expect(call?.body).toEqual({
      company_id: COMPANY,
      mix_design_id: null,
      name: 'Mezcla nueva',
      strength_kg_cm2: '250',
      slump_cm: '12.5',
      max_aggregate_size_mm: '9.5',
      lines: [
        {
          material_id: CEMENT,
          quantity_per_m3: '330.125',
          quantity_unit: 'kg',
        },
      ],
    });
    expect(call?.rawBody).toContain('"quantity_per_m3":"330.125"');
    expect(call?.rawBody).toContain('"quantity_unit":"kg"');
  });

  test('edits the mix design it names', async () => {
    const { client, requests } = fakeClient(() => json(200, MIX));
    expect(await saveMixDesign(client, COMPANY, MIX, input)).toEqual({
      ok: true,
      id: MIX,
    });
    expect(requests[0]?.body).toMatchObject({ mix_design_id: MIX });
  });

  test('a name the company already has is duplicateName, without a report', async () => {
    const { client } = fakeClient(() =>
      json(409, {
        code: '23505',
        details: 'Key (company_id, lower(name))=(…) already exists.',
        hint: null,
        message:
          'duplicate key value violates unique constraint "mix_designs_company_id_lower_name_key"',
      }),
    );
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: false,
      error: 'duplicateName',
    });
  });

  test('a line whose material changed its unit is unitMismatch, without a report', async () => {
    const { client } = fakeClient(() =>
      json(400, {
        code: '22023',
        details: null,
        hint: null,
        message: 'mix_design_line_unit_mismatch',
      }),
    );
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: false,
      error: 'unitMismatch',
    });
  });

  test('an RLS refusal is notAllowed', async () => {
    const { client } = fakeClient(() =>
      json(403, {
        code: '42501',
        message:
          'new row violates row-level security policy for table "mix_designs"',
      }),
    );
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
  });

  test('a failed fetch is network', async () => {
    const { client } = fakeClient(() => {
      throw new TypeError('Network request failed');
    });
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: false,
      error: 'network',
    });
  });

  test('an answer that is not an id is unknown, with a report', async () => {
    const { client } = fakeClient(() => json(200, { id: MIX }));
    expect(await saveMixDesign(client, COMPANY, null, input)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'save', status: 200 },
    });
  });
});

describe('setMixDesignArchived', () => {
  test('archives with a plain update; the database stamps the time', async () => {
    const { client, requests } = fakeClient(() =>
      json(200, [{ ...mixRow, archived_at: '2026-12-18T09:00:00+00:00' }]),
    );
    expect(await setMixDesignArchived(client, COMPANY, MIX, true)).toEqual({
      ok: true,
      mix: expect.objectContaining({
        id: MIX,
        archivedAt: '2026-12-18T09:00:00+00:00',
      }),
    });
    const update = requests[0];
    expect(update?.method).toBe('PATCH');
    expect(update?.path).toBe('/rest/v1/mix_designs');
    expect(update?.query.get('id')).toBe(`eq.${MIX}`);
    expect(update?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(Object.keys(update?.body ?? {})).toEqual(['archived_at']);
    expect(update?.body).not.toEqual({ archived_at: null });
  });

  test('restores by clearing archived_at', async () => {
    const { client, requests } = fakeClient(() => json(200, [mixRow]));
    expect(await setMixDesignArchived(client, COMPANY, MIX, false)).toEqual({
      ok: true,
      mix: expect.objectContaining({ id: MIX, archivedAt: null }),
    });
    expect(requests[0]?.body).toEqual({ archived_at: null });
  });

  test('a mix design the update did not reach is notFound', async () => {
    const { client } = fakeClient(() => json(200, []));
    expect(await setMixDesignArchived(client, COMPANY, MIX, true)).toEqual({
      ok: false,
      error: 'notFound',
    });
  });
});
