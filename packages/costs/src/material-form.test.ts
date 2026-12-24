import { describe, expect, test } from 'bun:test';

import {
  EMPTY_MATERIAL_FORM,
  materialFieldError,
  materialFormSchema,
} from './material-form';

const filled = {
  name: '  Arena de río ',
  kind: 'aggregate',
  quantityUnit: 'kg',
  density: '1550',
};

// The insert body as plain data, so the tests compare it without the brands.
const body = (values: unknown): Record<string, unknown> => ({
  ...materialFormSchema.parse(values),
});

// The field each issue points to and its message, in order.
const issues = (values: unknown) => {
  const parsed = materialFormSchema.safeParse(values);
  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('materialFormSchema', () => {
  test('gives the insert body: trimmed name, kind, unit and the density as exact text', () => {
    expect(body(filled)).toEqual({
      name: 'Arena de río',
      kind: 'aggregate',
      quantity_unit: 'kg',
      density_kg_per_m3: '1550',
    });
  });

  test('an empty density is null, and a density keeps up to 3 decimals as text', () => {
    expect(body({ ...filled, density: '  ' }).density_kg_per_m3).toBeNull();
    expect(body({ ...filled, density: '1550.125' }).density_kg_per_m3).toBe(
      '1550.125',
    );
  });

  test('a density typed with its thousands grouped, as the app shows it, is the same number', () => {
    expect(body({ ...filled, density: '1,550' }).density_kg_per_m3).toBe(
      '1550',
    );
    expect(body({ ...filled, density: ' 1,550.125 ' }).density_kg_per_m3).toBe(
      '1550.125',
    );
  });

  test('the empty form asks for a name, a kind and a unit', () => {
    expect(issues(EMPTY_MATERIAL_FORM)).toEqual([
      ['name', 'nameRequired'],
      ['kind', 'kindRequired'],
      ['quantityUnit', 'unitRequired'],
    ]);
  });

  test('a density that is not a plain positive decimal says why', () => {
    expect(issues({ ...filled, density: '12,5' })).toEqual([
      ['density', 'densityFormat'],
    ]);
    expect(issues({ ...filled, density: '-5' })).toEqual([
      ['density', 'densityFormat'],
    ]);
    expect(issues({ ...filled, density: '0' })).toEqual([
      ['density', 'densityNotPositive'],
    ]);
    expect(issues({ ...filled, density: '1.2345' })).toEqual([
      ['density', 'densityTooManyDecimals'],
    ]);
  });

  test('liters are a unit in the mix', () => {
    expect(
      body({ ...filled, kind: 'water', quantityUnit: 'l' }).quantity_unit,
    ).toBe('l');
  });
});

describe('materialFieldError', () => {
  test('a known message is its copy key, an unknown one is unknownField', () => {
    expect(materialFieldError(undefined)).toBeNull();
    expect(materialFieldError('nameRequired')).toBe('nameRequired');
    expect(materialFieldError('something else')).toBe('unknownField');
  });
});
