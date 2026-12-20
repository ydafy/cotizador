import { describe, expect, test } from 'bun:test';

import { densityKgPerM3, materialId, type MaterialId } from './materials';
import {
  mixDesignInput,
  quantityPerM3,
  type QuantityPerM3,
} from './mix-designs';

const CEMENT_ID = '6f1c2b0e-8d4a-4c3b-9a5e-1f2d3c4b5a69';
const WATER_ID = '0b7e9d2a-3c4f-4a1b-8e6d-5f4c3b2a1d0e';

const validMix = {
  name: '  f′c 250 rev 10  ',
  strength_kg_cm2: '250',
  slump_cm: '10',
  max_aggregate_size_mm: '19',
  lines: [
    { material_id: CEMENT_ID, quantity_per_m3: '350', quantity_unit: 'kg' },
    { material_id: WATER_ID, quantity_per_m3: '205.5', quantity_unit: 'l' },
  ],
};

/** Mix design lines with distinct example material ids. */
const exampleLines = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    material_id: `6f1c2b0e-8d4a-4c3b-9a5e-${index.toString().padStart(12, '0')}`,
    quantity_per_m3: '1',
    quantity_unit: 'kg',
  }));

describe('mixDesignInput', () => {
  test('parses a mix, trims its name, and normalizes its numbers', () => {
    expect(
      mixDesignInput.parse({
        ...validMix,
        max_aggregate_size_mm: '9.50',
        lines: [
          {
            material_id: CEMENT_ID,
            quantity_per_m3: '350.000',
            quantity_unit: 'kg',
          },
        ],
      }) as unknown,
    ).toEqual({
      name: 'f′c 250 rev 10',
      strength_kg_cm2: '250',
      slump_cm: '10',
      max_aggregate_size_mm: '9.5',
      lines: [
        { material_id: CEMENT_ID, quantity_per_m3: '350', quantity_unit: 'kg' },
      ],
    });
  });

  test('accepts the example mix', () => {
    expect(mixDesignInput.safeParse(validMix).success).toBe(true);
  });

  test.each([
    [{ name: '  ' }, 'a blank name'],
    [{ strength_kg_cm2: 250 }, 'a numeric strength'],
    [{ strength_kg_cm2: '0' }, 'a zero strength'],
    [{ strength_kg_cm2: '250.5' }, 'a fractional strength'],
    [{ slump_cm: '-10' }, 'a negative slump'],
    [{ slump_cm: '10.25' }, 'a slump with two decimals'],
    [{ max_aggregate_size_mm: '0' }, 'a zero aggregate size'],
    [{ max_aggregate_size_mm: '19e0' }, 'an exponent'],
    [{ lines: [] }, 'no lines'],
    [
      {
        lines: [
          { material_id: CEMENT_ID, quantity_per_m3: '0', quantity_unit: 'kg' },
        ],
      },
      'a zero quantity',
    ],
    [
      {
        lines: [
          { material_id: CEMENT_ID, quantity_per_m3: 350, quantity_unit: 'kg' },
        ],
      },
      'a numeric quantity',
    ],
    [
      {
        lines: [
          {
            material_id: CEMENT_ID,
            quantity_per_m3: '1.2345',
            quantity_unit: 'kg',
          },
        ],
      },
      'a quantity with four decimals',
    ],
    [
      {
        lines: [
          {
            material_id: 'cement',
            quantity_per_m3: '350',
            quantity_unit: 'kg',
          },
        ],
      },
      'a malformed material id',
    ],
    [
      { lines: [{ material_id: CEMENT_ID, quantity_per_m3: '350' }] },
      'a line without the unit its quantity was entered in',
    ],
    [
      {
        lines: [
          {
            material_id: CEMENT_ID,
            quantity_per_m3: '350',
            quantity_unit: 't',
          },
        ],
      },
      'a line in a unit a material quantity does not take',
    ],
  ])('rejects %p (%s)', (fields) => {
    expect(mixDesignInput.safeParse({ ...validMix, ...fields }).success).toBe(
      false,
    );
  });

  test('rejects a material listed twice and points at the second line', () => {
    const result = mixDesignInput.safeParse({
      ...validMix,
      lines: [
        { material_id: CEMENT_ID, quantity_per_m3: '350', quantity_unit: 'kg' },
        { material_id: WATER_ID, quantity_per_m3: '205', quantity_unit: 'l' },
        { material_id: CEMENT_ID, quantity_per_m3: '10', quantity_unit: 'kg' },
      ],
    });
    expect(result.success).toBe(false);
    expect(
      result.error?.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      })),
    ).toEqual([
      {
        path: ['lines', 2, 'material_id'],
        message: 'mix_design_duplicate_material',
      },
    ]);
  });

  test('keeps units and ids apart at the type level', () => {
    // @ts-expect-error a density in kg/m³ is not a quantity per m³
    const quantity: QuantityPerM3 = densityKgPerM3.parse('2400');
    // @ts-expect-error a plain string is not a material id until it is parsed
    const id: MaterialId = CEMENT_ID;
    expect(quantity as string).toBe(quantityPerM3.parse('2400') as string);
    expect(id as string).toBe(materialId.parse(CEMENT_ID) as string);
  });

  test('accepts 50 lines and refuses 51 by name', () => {
    expect(
      mixDesignInput.safeParse({ ...validMix, lines: exampleLines(50) })
        .success,
    ).toBe(true);
    const result = mixDesignInput.safeParse({
      ...validMix,
      lines: exampleLines(51),
    });
    expect(
      result.error?.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      })),
    ).toEqual([{ path: ['lines'], message: 'mix_design_lines_too_many' }]);
  });

  test('treats the same id in another letter case as a duplicate', () => {
    const result = mixDesignInput.safeParse({
      ...validMix,
      lines: [
        { material_id: CEMENT_ID, quantity_per_m3: '350', quantity_unit: 'kg' },
        {
          material_id: CEMENT_ID.toUpperCase(),
          quantity_per_m3: '10',
          quantity_unit: 'kg',
        },
      ],
    });
    expect(result.success).toBe(false);
  });
});
