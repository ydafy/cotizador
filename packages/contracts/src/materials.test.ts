import { describe, expect, test } from 'bun:test';

import {
  EARLIEST_PRICE_DATE,
  MATERIAL_KINDS,
  PURCHASE_UNITS,
  QUANTITY_UNITS,
  newMaterialInput,
  newMaterialPriceInput,
} from './materials';

const MATERIAL_ID = '6f1c2b0e-8d4a-4c3b-9a5e-1f2d3c4b5a69';

describe('newMaterialInput', () => {
  test('parses a material and trims its name', () => {
    expect(
      newMaterialInput.parse({
        name: '  Cemento CPC 30R  ',
        kind: 'cement',
        quantity_unit: 'kg',
        density_kg_per_m3: '1500.5',
      }) as unknown,
    ).toEqual({
      name: 'Cemento CPC 30R',
      kind: 'cement',
      quantity_unit: 'kg',
      density_kg_per_m3: '1500.5',
    });
  });

  test('density is optional and may be null', () => {
    const withoutDensity = newMaterialInput.parse({
      name: 'Aditivo',
      kind: 'admixture',
      quantity_unit: 'l',
    });
    expect(withoutDensity.density_kg_per_m3 ?? null).toBeNull();
    const nullDensity = newMaterialInput.parse({
      name: 'Agua',
      kind: 'water',
      quantity_unit: 'l',
      density_kg_per_m3: null,
    });
    expect(nullDensity.density_kg_per_m3).toBeNull();
  });

  test('lists the kinds and units of the spec', () => {
    expect([...MATERIAL_KINDS]).toEqual([
      'cement',
      'aggregate',
      'water',
      'admixture',
      'fiber',
      'other',
    ]);
    expect([...QUANTITY_UNITS]).toEqual(['kg', 'l']);
    expect([...PURCHASE_UNITS]).toEqual(['kg', 't', 'm3', 'l', 'bag']);
  });

  test.each([
    [{ name: '   ', kind: 'cement', quantity_unit: 'kg' }, 'a blank name'],
    [{ name: '', kind: 'cement', quantity_unit: 'kg' }, 'an empty name'],
    [{ kind: 'cement', quantity_unit: 'kg' }, 'a missing name'],
    [{ name: 'Grava', kind: 'gravel', quantity_unit: 'kg' }, 'an unknown kind'],
    [
      { name: 'Grava', kind: 'aggregate', quantity_unit: 'm3' },
      'a unit other than kg or l',
    ],
    [
      {
        name: 'Grava',
        kind: 'aggregate',
        quantity_unit: 'kg',
        density_kg_per_m3: 1600,
      },
      'a numeric density',
    ],
    [
      {
        name: 'Grava',
        kind: 'aggregate',
        quantity_unit: 'kg',
        density_kg_per_m3: '0',
      },
      'a zero density',
    ],
    [
      {
        name: 'Grava',
        kind: 'aggregate',
        quantity_unit: 'kg',
        density_kg_per_m3: '-1600',
      },
      'a negative density',
    ],
  ])('rejects %p (%s)', (input) => {
    expect(newMaterialInput.safeParse(input).success).toBe(false);
  });
});

/** What the contract says about the date of a price. */
const issuesFrom = (validFrom: string) => {
  const parsed = newMaterialPriceInput.safeParse({
    material_id: MATERIAL_ID,
    price_before_iva_cents: 0,
    purchase_unit: 'l',
    valid_from: validFrom,
  });
  return parsed.success
    ? []
    : parsed.error.issues.map(({ path, message }) => [path, message]);
};

describe('newMaterialPriceInput', () => {
  test('parses a price by ton with no bag size', () => {
    expect(
      newMaterialPriceInput.parse({
        material_id: MATERIAL_ID,
        price_before_iva_cents: 285_000,
        purchase_unit: 't',
        valid_from: '2026-12-17',
      }) as unknown,
    ).toEqual({
      material_id: MATERIAL_ID,
      price_before_iva_cents: 285_000,
      purchase_unit: 't',
      bag_kg: null,
      valid_from: '2026-12-17',
    });
  });

  test('parses a price by bag with its kg', () => {
    expect(
      newMaterialPriceInput.parse({
        material_id: MATERIAL_ID,
        price_before_iva_cents: 26_500,
        purchase_unit: 'bag',
        bag_kg: '50',
        valid_from: '2027-01-01',
      }) as unknown,
    ).toEqual({
      material_id: MATERIAL_ID,
      price_before_iva_cents: 26_500,
      purchase_unit: 'bag',
      bag_kg: '50',
      valid_from: '2027-01-01',
    });
  });

  test('accepts a zero price', () => {
    expect(
      newMaterialPriceInput.safeParse({
        material_id: MATERIAL_ID,
        price_before_iva_cents: 0,
        purchase_unit: 'l',
        valid_from: '2026-12-17',
      }).success,
    ).toBe(true);
  });

  test('takes no date before the earliest day of a price', () => {
    expect(EARLIEST_PRICE_DATE).toBe('2020-01-01');
    expect(issuesFrom('2020-01-01')).toEqual([]);
    for (const early of ['2019-12-31', '0202-12-20']) {
      expect(issuesFrom(early)).toEqual([
        [['valid_from'], 'valid_from_too_early'],
      ]);
    }
  });

  test('says one thing about a date that is not one', () => {
    for (const wrong of ['', '2019-13-01', '2026-02-31']) {
      expect(issuesFrom(wrong)).toEqual([
        [['valid_from'], 'valid_from_invalid'],
      ]);
    }
  });

  test.each([
    [
      { price_before_iva_cents: 26_500, purchase_unit: 'bag' },
      'a bag with no kg',
    ],
    [
      { price_before_iva_cents: 26_500, purchase_unit: 'bag', bag_kg: null },
      'a bag with null kg',
    ],
    [
      { price_before_iva_cents: 26_500, purchase_unit: 'bag', bag_kg: '0' },
      'a bag of zero kg',
    ],
    [
      { price_before_iva_cents: 26_500, purchase_unit: 'bag', bag_kg: 50 },
      'a numeric bag kg',
    ],
    [
      { price_before_iva_cents: 285_000, purchase_unit: 't', bag_kg: '50' },
      'a bag kg on a unit other than bag',
    ],
    [
      { price_before_iva_cents: 285_000, purchase_unit: 'ton' },
      'an unknown unit',
    ],
    [
      { price_before_iva_cents: 2850.5, purchase_unit: 't' },
      'fractional cents',
    ],
    [{ price_before_iva_cents: -1, purchase_unit: 't' }, 'a negative price'],
    [
      { price_before_iva_cents: '285000', purchase_unit: 't' },
      'a price as a string',
    ],
    [
      {
        price_before_iva_cents: 285_000,
        purchase_unit: 't',
        material_id: 'not-a-uuid',
      },
      'a malformed material id',
    ],
    [
      {
        price_before_iva_cents: 285_000,
        purchase_unit: 't',
        valid_from: '2026-13-01',
      },
      'an invalid date',
    ],
    [
      {
        price_before_iva_cents: 285_000,
        purchase_unit: 't',
        valid_from: '2026-12-17T10:00:00Z',
      },
      'a timestamp',
    ],
    [
      {
        price_before_iva_cents: 285_000,
        purchase_unit: 't',
        valid_from: undefined,
      },
      'a missing date',
    ],
  ])('rejects %p (%s)', (fields) => {
    expect(
      newMaterialPriceInput.safeParse({
        material_id: MATERIAL_ID,
        valid_from: '2026-12-17',
        ...fields,
      }).success,
    ).toBe(false);
  });
});
