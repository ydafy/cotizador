import { describe, expect, test } from 'bun:test';

import {
  materialFormSchema,
  type NewMaterialInput,
} from '@cotizador/costs/material-form';
import {
  materialId,
  priceFormSchema,
  type NewMaterialPriceInput,
} from '@cotizador/costs/price-form';

import { createAdminClient } from '@/shared/supabase/create-admin-client';

import { saveMaterial, savePrice } from './save-materials';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';

// Invented prices and materials, not partner data.
const PRICE: NewMaterialPriceInput = priceFormSchema(
  materialId.parse(CEMENT),
).parse({
  price: '3,450.50',
  purchaseUnit: 'bag',
  bagKg: '42.50',
  validFrom: '20/12/2026',
});
const priceRow = (changes: object = {}) => ({
  id: '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  material_id: CEMENT,
  price_before_iva_cents: 345050,
  purchase_unit: 'bag',
  bag_kg: '42.500',
  valid_from: '2026-12-20',
  ...changes,
});
const MATERIAL: NewMaterialInput = materialFormSchema.parse({
  name: ' Cemento ',
  kind: 'cement',
  quantityUnit: 'kg',
  density: '1550.10',
});
const materialRow = (changes: object = {}) => ({
  id: CEMENT,
  name: 'Cemento',
  kind: 'cement',
  quantity_unit: 'kg',
  density_kg_per_m3: '1550.1',
  ...changes,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
// Saves that may have reached the server: a gateway's page, and a success whose
// row the panel cannot read.
const BAD_GATEWAY = () => new Response('<html>502</html>', { status: 502 });
const UNREADABLE = () => json(201, { id: 'not a row' });
const DUPLICATE = () => json(409, { code: '23505', message: 'duplicate key' });
type Reply = (() => Response) | 'dropped' | 'no answer';

/** A server that answers the insert with `insert` and each read by its table. */
const setUp = (insert: Reply, tables: Record<string, Reply> = {}) => {
  const inserts: { table: string; body: unknown }[] = [];
  const reports: unknown[] = [];
  let reads = 0;
  const client = createAdminClient(
    {
      supabaseUrl: 'http://127.0.0.1:1',
      supabasePublishableKey: 'test-placeholder-not-a-credential',
    },
    {
      timeoutMs: 20,
      fetch: async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const table = url.pathname.split('/').at(-1) ?? '';
        const isInsert = init?.method === 'POST';
        if (isInsert) {
          inserts.push({ table, body: await new Response(init.body).json() });
        } else {
          reads += 1;
        }
        const reply = isInsert ? insert : (tables[table] ?? 'no answer');
        if (reply === 'dropped') {
          throw new TypeError('Failed to fetch');
        }
        if (reply === 'no answer') {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason);
            });
          });
        }
        return reply();
      },
    },
  );
  return {
    server: {
      client,
      companyId: COMPANY,
      report: (report: unknown) => {
        if (report) {
          reports.push(report);
        }
      },
    },
    inserts,
    reports,
    reads: () => reads,
  };
};

const list =
  (...rows: object[]) =>
  () =>
    json(200, rows);

describe('savePrice', () => {
  test('sends exact cents and the bag kg as text, once, and reads nothing', async () => {
    const { server, inserts, reads } = setUp(() => json(201, priceRow()));
    expect(await savePrice(server, PRICE, false)).toMatchObject({
      ok: true,
      row: { priceBeforeIvaCents: 345050, validFrom: '2026-12-20' },
    });
    expect(inserts).toEqual([
      {
        table: 'material_prices',
        body: {
          company_id: COMPANY,
          material_id: CEMENT,
          price_before_iva_cents: 345050,
          purchase_unit: 'bag',
          bag_kg: '42.5',
          valid_from: '2026-12-20',
        },
      },
    ]);
    expect(reads()).toBe(0);
  });

  test.each<[string, Reply, string]>([
    ['dropped', 'dropped', 'network'],
    ['left with no answer', 'no answer', 'timeout'],
    ['answered by a gateway', BAD_GATEWAY, 'unclear'],
    ['answered with no row', UNREADABLE, 'unclear'],
  ])(
    'an insert that was %s: the prices say what happened, and nothing is sent again',
    async (_label, insert, error) => {
      const outcomes: unknown[] = [];
      for (const rows of [
        list(priceRow()),
        list(priceRow({ price_before_iva_cents: 345000 })),
        list(),
        'no answer' as const,
      ]) {
        const { server, inserts } = setUp(insert, {
          materials: list(materialRow()),
          material_prices: rows,
        });
        const result = await savePrice(server, PRICE, false);
        outcomes.push(result.ok ? result.row.id : result.error);
        expect(inserts).toHaveLength(1);
      }
      expect(outcomes).toEqual([
        priceRow().id,
        'duplicateDate',
        error,
        'unconfirmed',
      ]);
    },
  );

  test('a refused date on a first attempt is a duplicate, even with the same price', async () => {
    const { server, reads } = setUp(DUPLICATE, {
      materials: list(materialRow()),
      material_prices: list(priceRow()),
    });
    expect(await savePrice(server, PRICE, false)).toEqual({
      ok: false,
      error: 'duplicateDate',
    });
    expect(reads()).toBe(0);
  });

  test('a refused date after an attempt with no answer can be that attempt', async () => {
    const tables = { materials: list(materialRow()) };
    const same = setUp(DUPLICATE, {
      ...tables,
      material_prices: list(priceRow()),
    });
    expect(await savePrice(same.server, PRICE, true)).toMatchObject({
      ok: true,
    });
    const other = setUp(DUPLICATE, {
      ...tables,
      material_prices: list(priceRow({ price_before_iva_cents: 1 })),
    });
    expect(await savePrice(other.server, PRICE, true)).toEqual({
      ok: false,
      error: 'duplicateDate',
    });
  });

  test('a save with an unclear answer is reported once, without what it said', async () => {
    const tables = {
      materials: list(materialRow()),
      material_prices: list(priceRow()),
    };
    const gateway = setUp(BAD_GATEWAY, tables);
    await savePrice(gateway.server, PRICE, false);
    expect(gateway.reports).toEqual([{ step: 'addPrice', status: 502 }]);
    const unreadable = setUp(UNREADABLE, tables);
    await savePrice(unreadable.server, PRICE, false);
    expect(unreadable.reports).toEqual([{ step: 'addPrice', status: 201 }]);
  });

  test('any other refusal is told as it is, and reported without its message', async () => {
    const { server, reports, reads } = setUp(() =>
      json(500, { code: 'XX000', message: 'Cemento $3,450.50' }),
    );
    expect(await savePrice(server, PRICE, true)).toEqual({
      ok: false,
      error: 'unknown',
    });
    expect(reports).toEqual([{ step: 'addPrice', status: 500, code: 'XX000' }]);
    expect(reads()).toBe(0);
  });
});

describe('saveMaterial', () => {
  test('sends the trimmed name and the density as text, once', async () => {
    const { server, inserts, reads } = setUp(() => json(201, materialRow()));
    expect(await saveMaterial(server, MATERIAL, false)).toMatchObject({
      ok: true,
      row: { id: CEMENT, name: 'Cemento' },
    });
    expect(inserts).toEqual([
      {
        table: 'materials',
        body: {
          company_id: COMPANY,
          name: 'Cemento',
          kind: 'cement',
          quantity_unit: 'kg',
          density_kg_per_m3: '1550.1',
        },
      },
    ]);
    expect(reads()).toBe(0);
  });

  test.each<[string, Reply, string]>([
    ['no answer', 'dropped', 'network'],
    ['a gateway error', BAD_GATEWAY, 'unclear'],
    ['no row it can read', UNREADABLE, 'unclear'],
  ])(
    'with %s, the materials say what happened',
    async (_label, insert, error) => {
      const outcomes: unknown[] = [];
      for (const rows of [
        list(materialRow()),
        list(materialRow({ name: 'CEMENTO' })),
        list(),
        'no answer' as const,
      ]) {
        const { server } = setUp(insert, {
          materials: rows,
          material_prices: list(),
        });
        const result = await saveMaterial(server, MATERIAL, false);
        outcomes.push(result.ok ? result.row.id : result.error);
      }
      expect(outcomes).toEqual([CEMENT, 'duplicateName', error, 'unconfirmed']);
    },
  );

  test('a refused name is a duplicate, and only after no answer can be its own', async () => {
    const tables = {
      materials: list(materialRow()),
      material_prices: list(),
    };
    expect(
      await saveMaterial(setUp(DUPLICATE, tables).server, MATERIAL, false),
    ).toEqual({ ok: false, error: 'duplicateName' });
    expect(
      await saveMaterial(setUp(DUPLICATE, tables).server, MATERIAL, true),
    ).toMatchObject({ ok: true, row: { id: CEMENT } });
  });
});
