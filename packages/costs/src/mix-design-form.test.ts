import { describe, expect, test } from 'bun:test';

import type { QuantityUnit } from '@cotizador/contracts/materials';

import {
  EMPTY_MIX_DESIGN_FORM,
  mixDesignFieldError,
  mixDesignFormSchema,
  mixDesignFormValues,
  type MixDesignFormValues,
} from './mix-design-form';

// Example recipe from the artboard 01-listas-y-detalle, not partner data.
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const WATER = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const UNKNOWN = '3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f';

// The unit each material shows in the form.
const shownUnits = new Map<string, QuantityUnit>([
  [CEMENT, 'kg'],
  [WATER, 'l'],
]);
const schema = mixDesignFormSchema((materialId) => shownUnits.get(materialId));

const filled: MixDesignFormValues = {
  name: "  f'c 250 · Rev. 10 · TMA 19  ",
  strength: '250',
  slump: '10',
  maxAggregateSize: '19',
  lines: [
    { materialId: CEMENT, quantity: '330' },
    { materialId: WATER, quantity: ' 205.5 ' },
  ],
};

const issues = (values: MixDesignFormValues) => {
  const result = schema.safeParse(values);
  return result.success
    ? []
    : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('mixDesignFormSchema', () => {
  test('a filled form becomes the save input: the name trimmed, numbers as exact text, each line in the unit its material shows', () => {
    expect(schema.parse(filled) as unknown).toEqual({
      name: "f'c 250 · Rev. 10 · TMA 19",
      strength_kg_cm2: '250',
      slump_cm: '10',
      max_aggregate_size_mm: '19',
      lines: [
        { material_id: CEMENT, quantity_per_m3: '330', quantity_unit: 'kg' },
        { material_id: WATER, quantity_per_m3: '205.5', quantity_unit: 'l' },
      ],
    });
  });

  test('numbers typed with their thousands grouped, as the app shows them, are the same numbers', () => {
    const parsed = schema.parse({
      ...filled,
      strength: '1,000',
      slump: '1,010',
      maxAggregateSize: '1,019.5',
      lines: [{ materialId: CEMENT, quantity: '1,050.125' }],
    }) as unknown;
    expect(parsed).toMatchObject({
      strength_kg_cm2: '1000',
      slump_cm: '1010',
      max_aggregate_size_mm: '1019.5',
      lines: [{ quantity_per_m3: '1050.125' }],
    });
  });

  test('a decimal comma is refused in every number, never read as thousands', () => {
    expect(
      issues({
        ...filled,
        strength: '25,0',
        slump: '12,5',
        maxAggregateSize: '9,5',
        lines: [{ materialId: CEMENT, quantity: '0,350' }],
      }),
    ).toEqual([
      ['strength', 'numberFormat'],
      ['slump', 'numberFormat'],
      ['maxAggregateSize', 'numberFormat'],
      ['lines.0.quantity', 'numberFormat'],
    ]);
  });

  test('a line whose material the form does not show is refused on its quantity', () => {
    expect(
      issues({ ...filled, lines: [{ materialId: UNKNOWN, quantity: '330' }] }),
    ).toEqual([['lines.0.quantity', 'unknownField']]);
  });

  test('the empty form asks for every field and a line', () => {
    expect(issues(EMPTY_MIX_DESIGN_FORM)).toEqual([
      ['name', 'nameRequired'],
      ['strength', 'numberRequired'],
      ['slump', 'numberRequired'],
      ['maxAggregateSize', 'numberRequired'],
      ['lines', 'linesEmpty'],
    ]);
  });

  test("f'c is a whole number; slump and TMA take one decimal", () => {
    expect(
      issues({
        ...filled,
        strength: '250.5',
        slump: '10.25',
        maxAggregateSize: '9.55',
      }),
    ).toEqual([
      ['strength', 'wholeNumber'],
      ['slump', 'oneDecimal'],
      ['maxAggregateSize', 'oneDecimal'],
    ]);
  });

  test('a number that is not positive or not a number says so', () => {
    expect(
      issues({
        ...filled,
        strength: '0',
        slump: 'diez',
        maxAggregateSize: '-19',
      }),
    ).toEqual([
      ['strength', 'notPositive'],
      ['slump', 'numberFormat'],
      ['maxAggregateSize', 'numberFormat'],
    ]);
  });

  test('each line needs a positive quantity with up to 3 decimals', () => {
    expect(
      issues({
        ...filled,
        lines: [
          { materialId: CEMENT, quantity: '' },
          { materialId: WATER, quantity: '205.1234' },
        ],
      }),
    ).toEqual([
      ['lines.0.quantity', 'numberRequired'],
      ['lines.1.quantity', 'threeDecimals'],
    ]);
    expect(
      issues({ ...filled, lines: [{ materialId: CEMENT, quantity: '0' }] }),
    ).toEqual([['lines.0.quantity', 'notPositive']]);
  });

  test('a material twice is refused on its second line', () => {
    expect(
      issues({
        ...filled,
        lines: [
          { materialId: CEMENT, quantity: '330' },
          { materialId: CEMENT, quantity: '10' },
        ],
      }),
    ).toEqual([['lines.1.quantity', 'duplicateMaterial']]);
  });
});

describe('mixDesignFormValues', () => {
  test('fills the form from a saved mix design, with another name for a copy', () => {
    const saved = {
      mix: {
        name: "f'c 250",
        strengthKgCm2: '250',
        slumpCm: '10',
        maxAggregateSizeMm: '9.5',
      },
      lines: [
        { materialId: CEMENT, quantityPerM3: '330' },
        { materialId: WATER, quantityPerM3: '205' },
      ],
    };
    expect(mixDesignFormValues(saved.mix, saved.lines)).toEqual({
      name: "f'c 250",
      strength: '250',
      slump: '10',
      maxAggregateSize: '9.5',
      lines: [
        { materialId: CEMENT, quantity: '330' },
        { materialId: WATER, quantity: '205' },
      ],
    });
    expect(
      mixDesignFormValues(saved.mix, saved.lines, "f'c 250 (copia)").name,
    ).toBe("f'c 250 (copia)");
  });
});

describe('mixDesignFieldError', () => {
  test('a known message is its copy key; an unknown one is unknownField', () => {
    expect(mixDesignFieldError('oneDecimal')).toBe('oneDecimal');
    expect(mixDesignFieldError('something_else')).toBe('unknownField');
    expect(mixDesignFieldError(undefined)).toBeNull();
  });
});
