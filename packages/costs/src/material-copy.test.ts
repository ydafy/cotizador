import { describe, expect, test } from 'bun:test';

import {
  MATERIAL_KINDS,
  PURCHASE_UNITS,
  QUANTITY_UNITS,
} from '@cotizador/contracts/materials';

import { PRICE_STATUSES } from './dated-prices';
import copy from './es-MX.json';
import { MATERIAL_ERROR_KEYS } from './material-error';
import { MATERIAL_FIELD_ERRORS } from './material-form';
import { PRICE_FIELD_ERRORS } from './price-form';

const { materials } = copy;

// Each group of the shared copy and the keys the code can ask it for
// (odd/tasks/share-costs-contracts.md, S5).
const groups: [string, Record<string, string>, readonly string[]][] = [
  ['errors', materials.errors, MATERIAL_ERROR_KEYS],
  ['formErrors', materials.formErrors, MATERIAL_FIELD_ERRORS],
  ['priceFormErrors', materials.priceFormErrors, PRICE_FIELD_ERRORS],
  ['status', materials.status, PRICE_STATUSES],
  ['kinds', materials.kinds, MATERIAL_KINDS],
  ['quantityUnits', materials.quantityUnits, QUANTITY_UNITS],
  ['purchaseUnits', materials.purchaseUnits, PURCHASE_UNITS],
  ['perUnit', materials.perUnit, PURCHASE_UNITS],
  ['unitShort', materials.unitShort, PURCHASE_UNITS],
];

describe('the materials copy', () => {
  test.each(groups)(
    'materials.%s has a text for every key, and no other key',
    (_name, texts, keys) => {
      expect(new Set(Object.keys(texts))).toEqual(new Set(keys));
      expect(Object.values(texts).filter((text) => !text.trim())).toEqual([]);
    },
  );

  test('a save with an unclear answer reads as an unknown failure', () => {
    expect(materials.errors).toHaveProperty(
      'unclear',
      materials.errors.unknown,
    );
  });
});
