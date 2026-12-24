import { describe, expect, test } from 'bun:test';

import { QUANTITY_UNITS } from '@cotizador/contracts/materials';

import copy from './es-MX.json';
import { MIX_DESIGN_ERROR_KEYS } from './mix-design-error';
import { MIX_DESIGN_FIELD_ERRORS } from './mix-design-form';

const { mixDesigns } = copy;

// Each group of the shared copy and the keys the code can ask it for
// (odd/tasks/share-costs-contracts.md, S5).
const groups: [string, Record<string, string>, readonly string[]][] = [
  ['errors', mixDesigns.errors, MIX_DESIGN_ERROR_KEYS],
  ['formErrors', mixDesigns.formErrors, MIX_DESIGN_FIELD_ERRORS],
  ['quantityUnits', mixDesigns.quantityUnits, QUANTITY_UNITS],
];

describe('the mix designs copy', () => {
  test.each(groups)(
    'mixDesigns.%s has a text for every key, and no other key',
    (_name, texts, keys) => {
      expect(new Set(Object.keys(texts))).toEqual(new Set(keys));
      expect(Object.values(texts).filter((text) => !text.trim())).toEqual([]);
    },
  );

  test('a save with an unclear answer reads as an unknown failure', () => {
    expect(mixDesigns.errors).toHaveProperty(
      'unclear',
      mixDesigns.errors.unknown,
    );
  });
});
