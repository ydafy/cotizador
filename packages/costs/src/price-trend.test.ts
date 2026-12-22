import { describe, expect, test } from 'bun:test';

import type { MaterialPrice } from './material-rows';
import { priceTrend, trendSpan } from './price-trend';

const TODAY = '2026-12-20';

// Invented prices, not partner data.
const price = (
  validFrom: string,
  priceBeforeIvaCents: number,
  unit: Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'> = {
    purchaseUnit: 't',
    bagKg: null,
  },
): MaterialPrice => ({
  id: `price-${validFrom}`,
  materialId: 'material',
  priceBeforeIvaCents,
  validFrom,
  ...unit,
});
const bag = (bagKg: string) => ({ purchaseUnit: 'bag', bagKg }) as const;

const dates = (prices: readonly MaterialPrice[]) =>
  prices.map((point) => point.validFrom);

describe('priceTrend', () => {
  test('goes from the oldest price to the current one, whatever the order', () => {
    const trend = priceTrend(
      [
        price('2026-09-01', 328000),
        price('2026-12-01', 345000),
        price('2026-06-03', 315000),
      ],
      TODAY,
    );
    expect(trend && dates(trend.points)).toEqual([
      '2026-06-03',
      '2026-09-01',
      '2026-12-01',
    ]);
    expect(trend?.scheduled).toBeNull();
    expect(trend?.startsAtUnitChange).toBe(false);
  });

  test('is null with no price, or only a scheduled one', () => {
    expect(priceTrend([], TODAY)).toBeNull();
    expect(priceTrend([price('2027-01-01', 345000)], TODAY)).toBeNull();
  });

  test('one price is one point', () => {
    const trend = priceTrend([price(TODAY, 345000)], TODAY);
    expect(trend && dates(trend.points)).toEqual([TODAY]);
    expect(trend?.startsAtUnitChange).toBe(false);
  });

  test('keeps consecutive equal prices', () => {
    const trend = priceTrend(
      [price('2026-10-01', 41000), price('2026-11-01', 41000)],
      TODAY,
    );
    expect(trend?.points).toHaveLength(2);
  });

  test('starts at the current unit, also when the older unit comes back (S5)', () => {
    const trend = priceTrend(
      [
        price('2026-06-01', 24000, bag('50')),
        price('2026-07-01', 330000),
        price('2026-08-01', 24500, bag('50.000')),
        price('2026-09-01', 25000, bag('50')),
      ],
      TODAY,
    );
    expect(trend && dates(trend.points)).toEqual(['2026-08-01', '2026-09-01']);
    expect(trend?.startsAtUnitChange).toBe(true);
  });

  test('starts at the current bag kg', () => {
    const trend = priceTrend(
      [
        price('2026-06-01', 24000, bag('42.5')),
        price('2026-08-01', 24500, bag('50')),
      ],
      TODAY,
    );
    expect(trend && dates(trend.points)).toEqual(['2026-08-01']);
    expect(trend?.startsAtUnitChange).toBe(true);
  });

  test('adds the next scheduled price only when it compares with the current one', () => {
    const past = price('2026-12-01', 345000);
    const next = price('2027-01-01', 359000);
    const later = price('2027-02-01', 370000);
    expect(priceTrend([later, next, past], TODAY)?.scheduled?.id).toBe(next.id);
    expect(
      priceTrend([price('2027-01-01', 25000, bag('50')), later, past], TODAY)
        ?.scheduled,
    ).toBeNull();
  });
});

const trendOf = (...prices: MaterialPrice[]) => {
  const trend = priceTrend(prices, TODAY);
  if (!trend) {
    throw new Error('the fixture has a current price');
  }
  return trend;
};

describe('trendSpan', () => {
  test('is shared: from the oldest point to the last scheduled date', () => {
    expect(
      trendSpan(
        [
          trendOf(price('2026-06-03', 1), price('2026-12-01', 2)),
          trendOf(
            price('2026-05-05', 1),
            price('2026-10-05', 2),
            price('2027-01-01', 3),
          ),
        ],
        TODAY,
      ),
    ).toEqual({ from: '2026-05-05', to: '2027-01-01' });
  });

  test('ends today with nothing scheduled', () => {
    expect(
      trendSpan(
        [trendOf(price('2026-06-03', 1), price('2026-12-01', 2))],
        TODAY,
      ),
    ).toEqual({ from: '2026-06-03', to: TODAY });
  });

  test('leaves out the materials that draw no line', () => {
    expect(
      trendSpan(
        [
          trendOf(price('2020-01-01', 1)),
          trendOf(price('2026-06-03', 1), price('2026-12-01', 2)),
        ],
        TODAY,
      ),
    ).toEqual({ from: '2026-06-03', to: TODAY });
    expect(trendSpan([trendOf(price('2020-01-01', 1))], TODAY)).toBeNull();
  });
});
