import { describe, expect, test } from 'bun:test';

import {
  loadedMaterial,
  materialListItems,
  parseMaterialRow,
  parseMaterialRows,
  parsePriceRow,
  parsePriceRows,
} from './material-rows';

const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const SAND = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';

const cementRow = {
  id: CEMENT,
  name: 'Cemento CPC 30R',
  kind: 'cement',
  quantity_unit: 'kg',
  density_kg_per_m3: null,
};
const sandRow = {
  id: SAND,
  name: 'Arena de río',
  kind: 'aggregate',
  quantity_unit: 'kg',
  density_kg_per_m3: 1550,
};
const priceRow = (validFrom: string, priceBeforeIvaCents: number) => ({
  id: `9b8a7c6d-5e4f-4a3b-9c2d-${validFrom.replaceAll('-', '').padStart(12, '0')}`,
  material_id: CEMENT,
  price_before_iva_cents: priceBeforeIvaCents,
  purchase_unit: 'bag',
  bag_kg: 50,
  valid_from: validFrom,
});

describe('loadedMaterial', () => {
  const loaded = {
    material: {
      id: CEMENT,
      name: 'Cemento CPC 30R',
      kind: 'cement' as const,
      quantityUnit: 'kg' as const,
      densityKgPerM3: null,
    },
    prices: [],
  };

  test('is the read of the material the screen opened', () => {
    expect(loadedMaterial(loaded, CEMENT)).toBe(loaded);
  });

  test('is null while the last read is of another material', () => {
    // The route changed in place; the new material has not answered yet.
    expect(loadedMaterial(loaded, SAND)).toBeNull();
    expect(loadedMaterial(undefined, CEMENT)).toBeNull();
  });
});

describe('parseMaterialRows', () => {
  test('reads the columns, with the density as exact text', () => {
    expect(parseMaterialRows([cementRow, sandRow])).toEqual([
      {
        id: CEMENT,
        name: 'Cemento CPC 30R',
        kind: 'cement',
        quantityUnit: 'kg',
        densityKgPerM3: null,
      },
      {
        id: SAND,
        name: 'Arena de río',
        kind: 'aggregate',
        quantityUnit: 'kg',
        densityKgPerM3: '1550',
      },
    ]);
  });

  test('a numeric that arrives as a string is kept as it came', () => {
    expect(
      parseMaterialRow({ ...sandRow, density_kg_per_m3: '1550.125' })
        ?.densityKgPerM3,
    ).toBe('1550.125');
  });

  test('a row the app cannot read makes the list null', () => {
    expect(parseMaterialRows([{ ...cementRow, kind: 'sand' }])).toBeNull();
    expect(parseMaterialRows([{ ...cementRow, name: '' }])).toBeNull();
    expect(
      parseMaterialRows([{ ...cementRow, density_kg_per_m3: Number.NaN }]),
    ).toBeNull();
    expect(parseMaterialRows({})).toBeNull();
  });
});

describe('parsePriceRows', () => {
  test('reads integer cents, the unit, the bag kg as text, and the date', () => {
    expect(parsePriceRows([priceRow('2026-12-01', 24500)])).toEqual([
      {
        id: priceRow('2026-12-01', 0).id,
        materialId: CEMENT,
        priceBeforeIvaCents: 24500,
        purchaseUnit: 'bag',
        bagKg: '50',
        validFrom: '2026-12-01',
      },
    ]);
  });

  test('refuses cents that are not a whole non-negative number, or a bad date', () => {
    expect(
      parsePriceRow({
        ...priceRow('2026-12-01', 1),
        price_before_iva_cents: 1.5,
      }),
    ).toBeNull();
    expect(
      parsePriceRow({
        ...priceRow('2026-12-01', 1),
        price_before_iva_cents: -1,
      }),
    ).toBeNull();
    expect(
      parsePriceRow({ ...priceRow('2026-12-01', 1), valid_from: '01/12/2026' }),
    ).toBeNull();
    expect(
      parsePriceRow({ ...priceRow('2026-12-01', 1), purchase_unit: 'box' }),
    ).toBeNull();
  });
});

describe('materialListItems', () => {
  test("pairs each material with its current price for the device's date, or none", () => {
    const materials = parseMaterialRows([cementRow, sandRow]) ?? [];
    const prices =
      parsePriceRows([
        priceRow('2026-12-19', 25200),
        priceRow('2026-12-01', 24500),
      ]) ?? [];
    const items = materialListItems(materials, prices, '2026-12-18');
    expect(
      items.map((item) => [
        item.material.name,
        item.current?.priceBeforeIvaCents,
      ]),
    ).toEqual([
      ['Cemento CPC 30R', 24500],
      ['Arena de río', undefined],
    ]);
    expect(items[1]?.current).toBeNull();
  });

  test('a material with only a scheduled price has no current price', () => {
    const materials = parseMaterialRows([cementRow]) ?? [];
    const prices = parsePriceRows([priceRow('2027-01-01', 25200)]) ?? [];
    expect(materialListItems(materials, prices, '2026-12-18')[0]?.current).toBe(
      null,
    );
  });
});
