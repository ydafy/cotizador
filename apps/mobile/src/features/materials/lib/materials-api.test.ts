import { describe, expect, test } from 'bun:test';

import {
  newMaterialInput,
  newMaterialPriceInput,
} from '@cotizador/contracts/materials';

import { fakeClient, json, pageOf } from '@/shared/supabase/fake-postgrest';

import {
  addMaterial,
  addMaterialPrice,
  loadMaterial,
  loadMaterials,
} from '@cotizador/costs/materials-api';

const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const PRICE = '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';

const materialRow = {
  id: CEMENT,
  name: 'Cemento CPC 40',
  kind: 'cement',
  quantity_unit: 'kg',
  density_kg_per_m3: null,
};
// Example price from the artboard, not partner data.
const priceRow = {
  id: PRICE,
  material_id: CEMENT,
  price_before_iva_cents: 24500,
  purchase_unit: 'bag',
  bag_kg: 50,
  valid_from: '2026-12-01',
};

describe('loadMaterials', () => {
  test("reads the company's materials by name and their prices newest first", async () => {
    const { client, requests } = fakeClient(({ path }) =>
      path === '/rest/v1/materials'
        ? json(200, [materialRow])
        : json(200, [priceRow]),
    );
    expect(await loadMaterials(client, COMPANY)).toMatchObject({
      ok: true,
      materials: [{ id: CEMENT, name: 'Cemento CPC 40' }],
      prices: [{ id: PRICE, priceBeforeIvaCents: 24500, bagKg: '50' }],
    });
    const materials = requests.find((r) => r.path === '/rest/v1/materials');
    expect(materials?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    // The id breaks ties, so pages neither repeat nor skip a row.
    expect(materials?.query.get('order')).toBe('name.asc,id.asc');
    const prices = requests.find((r) => r.path === '/rest/v1/material_prices');
    expect(prices?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(prices?.query.get('order')).toBe('valid_from.desc,id.asc');
    // Prices are stored before IVA (the column says so).
    expect(prices?.query.get('select')).toContain('price_before_iva_cents');
    // The current price is picked on the device, never by the UTC view.
    expect(
      requests.some((r) => r.path === '/rest/v1/current_material_prices'),
    ).toBe(false);
  });

  test('reads every material and price past the 1,000-row cap, page by page', async () => {
    // 1,001 rows each: one more than PostgREST answers for a select.
    const materials = Array.from({ length: 1001 }, () => ({
      ...materialRow,
      id: crypto.randomUUID(),
    }));
    const prices = Array.from({ length: 1001 }, () => ({
      ...priceRow,
      id: crypto.randomUUID(),
    }));
    const { client, requests } = fakeClient(({ path, query }) =>
      json(
        200,
        pageOf<unknown>(
          path === '/rest/v1/materials' ? materials : prices,
          query,
        ),
      ),
    );
    const result = await loadMaterials(client, COMPANY);
    expect(result.ok && result.materials.length).toBe(1001);
    expect(result.ok && result.prices.length).toBe(1001);
    for (const path of ['/rest/v1/materials', '/rest/v1/material_prices']) {
      const pages = requests.filter((r) => r.path === path);
      expect(pages.map((r) => r.query.get('offset'))).toEqual(['0', '1000']);
      expect(pages.map((r) => r.query.get('limit'))).toEqual(['1000', '1000']);
    }
  });

  test('reads the density and the bag kg as exact text, never a float (ADR 0004)', async () => {
    // 2^53 + 1: a JSON number would decode it as 9007199254740992.
    const { client, requests } = fakeClient(({ path }) =>
      path === '/rest/v1/materials'
        ? json(200, [{ ...materialRow, density_kg_per_m3: '9007199254740993' }])
        : json(200, [{ ...priceRow, bag_kg: '9007199254740993' }]),
    );
    expect(await loadMaterials(client, COMPANY)).toMatchObject({
      ok: true,
      materials: [{ densityKgPerM3: '9007199254740993' }],
      prices: [{ bagKg: '9007199254740993' }],
    });
    const materials = requests.find((r) => r.path === '/rest/v1/materials');
    expect(materials?.query.get('select')).toContain('density_kg_per_m3::text');
    const prices = requests.find((r) => r.path === '/rest/v1/material_prices');
    expect(prices?.query.get('select')).toContain('bag_kg::text');
  });

  test('a row the app cannot read is unknown, with a report', async () => {
    const { client } = fakeClient(({ path }) =>
      path === '/rest/v1/materials'
        ? json(200, [{ ...materialRow, kind: 'sand' }])
        : json(200, []),
    );
    expect(await loadMaterials(client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });
});

describe('loadMaterial', () => {
  test('reads one material of the company and its prices', async () => {
    const { client, requests } = fakeClient(({ path }) =>
      path === '/rest/v1/materials'
        ? json(200, [materialRow])
        : json(200, [priceRow]),
    );
    expect(await loadMaterial(client, COMPANY, CEMENT)).toMatchObject({
      ok: true,
      material: { id: CEMENT },
      prices: [{ id: PRICE }],
    });
    const material = requests.find((r) => r.path === '/rest/v1/materials');
    expect(material?.query.get('id')).toBe(`eq.${CEMENT}`);
    expect(material?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    const prices = requests.find((r) => r.path === '/rest/v1/material_prices');
    expect(prices?.query.get('material_id')).toBe(`eq.${CEMENT}`);
    expect(prices?.query.get('company_id')).toBe(`eq.${COMPANY}`);
  });

  test('reads every price of the material past the 1,000-row cap, page by page', async () => {
    // 1,001 prices: one more than PostgREST answers for a select.
    const prices = Array.from({ length: 1001 }, () => ({
      ...priceRow,
      id: crypto.randomUUID(),
    }));
    const { client, requests } = fakeClient(({ path, query }) =>
      path === '/rest/v1/materials'
        ? json(200, [materialRow])
        : json(200, pageOf<unknown>(prices, query)),
    );
    const result = await loadMaterial(client, COMPANY, CEMENT);
    expect(result.ok && result.prices.length).toBe(1001);
    const pages = requests.filter((r) => r.path === '/rest/v1/material_prices');
    expect(pages.map((r) => r.query.get('offset'))).toEqual(['0', '1000']);
    for (const page of pages) {
      expect(page.query.get('material_id')).toBe(`eq.${CEMENT}`);
      expect(page.query.get('company_id')).toBe(`eq.${COMPANY}`);
      // The id breaks ties, so pages neither repeat nor skip a row.
      expect(page.query.get('order')).toBe('valid_from.desc,id.asc');
    }
  });

  test('a material RLS hides or that does not exist is notFound', async () => {
    const { client } = fakeClient(() => json(200, []));
    expect(await loadMaterial(client, COMPANY, CEMENT)).toEqual({
      ok: false,
      error: 'notFound',
    });
  });
});

describe('addMaterial', () => {
  const input = newMaterialInput.parse({
    name: 'Arena de río',
    kind: 'aggregate',
    quantity_unit: 'kg',
    density_kg_per_m3: '1550.125',
  });

  test('inserts only the granted columns, the density as exact text', async () => {
    const { client, requests } = fakeClient(() =>
      json(201, {
        ...materialRow,
        name: 'Arena de río',
        kind: 'aggregate',
        density_kg_per_m3: 1550.125,
      }),
    );
    expect(await addMaterial(client, COMPANY, input)).toMatchObject({
      ok: true,
      material: { name: 'Arena de río', densityKgPerM3: '1550.125' },
    });
    const insert = requests[0];
    expect(insert?.method).toBe('POST');
    expect(insert?.path).toBe('/rest/v1/materials');
    expect(insert?.body).toEqual({
      company_id: COMPANY,
      name: 'Arena de río',
      kind: 'aggregate',
      quantity_unit: 'kg',
      density_kg_per_m3: '1550.125',
    });
    // A string in the JSON body, never a JavaScript number.
    expect(insert?.rawBody).toContain('"density_kg_per_m3":"1550.125"');
  });

  test('a duplicate name is duplicateName, without a report', async () => {
    const { client } = fakeClient(() =>
      json(409, {
        code: '23505',
        details: `Key (company_id, name)=(${COMPANY}, Arena de río) already exists.`,
        hint: null,
        message:
          'duplicate key value violates unique constraint "materials_company_id_name_key"',
      }),
    );
    expect(await addMaterial(client, COMPANY, input)).toEqual({
      ok: false,
      error: 'duplicateName',
    });
  });

  test('an RLS refusal is notAllowed', async () => {
    const { client } = fakeClient(() =>
      json(403, {
        code: '42501',
        details: null,
        hint: null,
        message:
          'new row violates row-level security policy for table "materials"',
      }),
    );
    expect(await addMaterial(client, COMPANY, input)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
  });

  test('a failed fetch is network', async () => {
    // A failed GET is retried by the client; an insert is not.
    const { client } = fakeClient(() => {
      throw new TypeError('Network request failed');
    });
    expect(await addMaterial(client, COMPANY, input)).toEqual({
      ok: false,
      error: 'network',
    });
  });

  test('an unknown failure carries a report without the name', async () => {
    const { client } = fakeClient(() =>
      json(500, { code: 'XX000', message: 'failed for Arena de río' }),
    );
    expect(await addMaterial(client, COMPANY, input)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'addMaterial', status: 500, code: 'XX000' },
    });
  });
});

describe('addMaterialPrice', () => {
  const input = newMaterialPriceInput.parse({
    material_id: CEMENT,
    price_before_iva_cents: 24500,
    purchase_unit: 'bag',
    bag_kg: '50',
    valid_from: '2026-12-01',
  });

  test('inserts only the granted columns: never created_by', async () => {
    const { client, requests } = fakeClient(() => json(201, priceRow));
    expect(await addMaterialPrice(client, COMPANY, input)).toMatchObject({
      ok: true,
      price: { id: PRICE, priceBeforeIvaCents: 24500, validFrom: '2026-12-01' },
    });
    const insert = requests[0];
    expect(insert?.method).toBe('POST');
    expect(insert?.path).toBe('/rest/v1/material_prices');
    expect(insert?.body).toEqual({
      company_id: COMPANY,
      material_id: CEMENT,
      price_before_iva_cents: 24500,
      purchase_unit: 'bag',
      bag_kg: '50',
      valid_from: '2026-12-01',
    });
  });

  test('a second price for the same day is duplicateDate', async () => {
    const { client } = fakeClient(() =>
      json(409, {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "material_prices_company_id_material_id_valid_from_key"',
      }),
    );
    expect(await addMaterialPrice(client, COMPANY, input)).toEqual({
      ok: false,
      error: 'duplicateDate',
    });
  });
});
