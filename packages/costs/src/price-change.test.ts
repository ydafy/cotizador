import { describe, expect, test } from 'bun:test';

import type { MaterialPrice } from './material-rows';
import { priceChange } from './price-change';

type Priced = Pick<
  MaterialPrice,
  'priceBeforeIvaCents' | 'purchaseUnit' | 'bagKg'
>;

// Invented prices, not partner data.
const perTon = (priceBeforeIvaCents: number): Priced => ({
  priceBeforeIvaCents,
  purchaseUnit: 't',
  bagKg: null,
});
const perBag = (priceBeforeIvaCents: number, bagKg: string): Priced => ({
  priceBeforeIvaCents,
  purchaseUnit: 'bag',
  bagKg,
});

describe('priceChange', () => {
  test('is the exact cents of difference, with its sign', () => {
    expect(priceChange(perTon(345000), perTon(328050))).toEqual({
      kind: 'changed',
      differenceCents: 16950,
    });
    expect(priceChange(perTon(39000), perTon(41000))).toEqual({
      kind: 'changed',
      differenceCents: -2000,
    });
  });

  test('two equal prices differ by 0', () => {
    expect(priceChange(perTon(41000), perTon(41000))).toEqual({
      kind: 'changed',
      differenceCents: 0,
    });
  });

  test('a price with none before it is the first', () => {
    expect(priceChange(perTon(345000), null)).toEqual({ kind: 'first' });
  });

  test('another purchase unit gives no amount (S5)', () => {
    expect(priceChange(perBag(24500, '50'), perTon(345000))).toEqual({
      kind: 'unitChanged',
    });
  });

  test('bags compare only with the same kg, as exact decimals', () => {
    expect(priceChange(perBag(24500, '50'), perBag(23000, '50.000'))).toEqual({
      kind: 'changed',
      differenceCents: 1500,
    });
    expect(priceChange(perBag(24500, '50'), perBag(23000, '42.5'))).toEqual({
      kind: 'unitChanged',
    });
  });

  test('a bag with no kg compares with nothing', () => {
    const unknownBag: Priced = { ...perBag(24500, ''), bagKg: null };
    expect(priceChange(unknownBag, unknownBag)).toEqual({
      kind: 'unitChanged',
    });
  });
});
