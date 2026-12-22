import { expect, test } from 'bun:test';

import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';

import { withSavedRows } from './saved-rows';

// Invented materials and prices, not partner data.
const material = (id: string, name = id): Material => ({
  id,
  name,
  kind: 'other',
  quantityUnit: 'kg',
  densityKgPerM3: null,
});
const price = (id: string): MaterialPrice => ({
  id,
  materialId: 'a',
  priceBeforeIvaCents: 100,
  purchaseUnit: 'kg',
  bagKg: null,
  validFrom: '2026-12-20',
});

test('adds the rows that the last read does not have yet', () => {
  expect(
    withSavedRows(
      { materials: [material('a')], prices: [price('p1')] },
      { materials: [material('b')], prices: [price('p2')] },
    ),
  ).toEqual({
    materials: [material('a'), material('b')],
    prices: [price('p1'), price('p2')],
  });
});

test('a row the read has is not repeated, and the read wins', () => {
  expect(
    withSavedRows(
      { materials: [material('a', 'Arena fina')], prices: [price('p1')] },
      { materials: [material('a', 'Arena')], prices: [price('p1')] },
    ),
  ).toEqual({
    materials: [material('a', 'Arena fina')],
    prices: [price('p1')],
  });
});
