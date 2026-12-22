import { describe, expect, test } from 'bun:test';

import { currentPrice, priceHistory, pricedMaterialIds } from './dated-prices';

// Example prices from the artboard 01-listas-y-detalle, not partner data.
const price = (validFrom: string, priceCents: number) => ({
  id: `price-${validFrom}`,
  validFrom,
  priceCents,
});

const exampleHistory = [
  price('2026-06-03', 315000),
  price('2027-01-01', 359000),
  price('2026-09-01', 328000),
  price('2026-12-01', 345000),
];

describe('priceHistory', () => {
  test('lists newest first: future ones scheduled, the latest past one current, the rest previous', () => {
    expect(
      priceHistory(exampleHistory, '2026-12-18').map((row) => [
        row.validFrom,
        row.status,
      ]),
    ).toEqual([
      ['2027-01-01', 'scheduled'],
      ['2026-12-01', 'current'],
      ['2026-09-01', 'previous'],
      ['2026-06-03', 'previous'],
    ]);
  });

  test('a price dated today is current', () => {
    const rows = priceHistory(
      [price('2026-12-18', 100), price('2026-12-01', 90)],
      '2026-12-18',
    );
    expect(rows.map((row) => row.status)).toEqual(['current', 'previous']);
  });

  test('only future prices: every one scheduled and none current', () => {
    const rows = priceHistory([price('2027-01-01', 100)], '2026-12-18');
    expect(rows.map((row) => row.status)).toEqual(['scheduled']);
  });

  test('keeps every field of each row', () => {
    const [row] = priceHistory([price('2026-12-01', 345000)], '2026-12-18');
    expect(row).toEqual({
      id: 'price-2026-12-01',
      validFrom: '2026-12-01',
      priceCents: 345000,
      status: 'current',
    });
  });
});

describe('pricedMaterialIds', () => {
  test('holds the materials with a price on or before today, never a scheduled-only one', () => {
    const prices = [
      { materialId: 'cement', validFrom: '2026-12-01' },
      { materialId: 'sand', validFrom: '2026-12-19' },
    ];
    expect([...pricedMaterialIds(prices, '2026-12-18')]).toEqual(['cement']);
    expect(pricedMaterialIds(prices, '2026-12-19').has('sand')).toBe(true);
    expect(pricedMaterialIds([], '2026-12-18').size).toBe(0);
  });
});

describe('currentPrice', () => {
  test('is the latest price that is not in the future', () => {
    expect(currentPrice(exampleHistory, '2026-12-18')?.priceCents).toBe(345000);
    expect(currentPrice(exampleHistory, '2027-01-01')?.priceCents).toBe(359000);
  });

  test('is null with no prices or only future ones', () => {
    expect(currentPrice([], '2026-12-18')).toBeNull();
    expect(currentPrice([price('2026-12-19', 100)], '2026-12-18')).toBeNull();
  });

  test('a Mexico evening: the price dated tomorrow in UTC is still scheduled', () => {
    // At 20:30 on 18 Dec in Mexico City the UTC date is already 19 Dec, and
    // current_material_prices (current_date in UTC) would show the new price.
    // The device's local date keeps the old one current until midnight.
    const prices = [price('2026-12-01', 345000), price('2026-12-19', 359000)];
    expect(currentPrice(prices, '2026-12-18')?.priceCents).toBe(345000);
    expect(priceHistory(prices, '2026-12-18').map((row) => row.status)).toEqual(
      ['scheduled', 'current'],
    );
    expect(currentPrice(prices, '2026-12-19')?.priceCents).toBe(359000);
  });
});
