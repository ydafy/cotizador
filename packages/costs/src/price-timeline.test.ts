import { describe, expect, test } from 'bun:test';

import type { MaterialPrice } from './material-rows';
import { priceTimeline, type TimelinePrice } from './price-timeline';

const TODAY = '2026-12-20';

// Invented prices, not partner data.
const price = (
  validFrom: string,
  priceBeforeIvaCents = 10000,
  unit: Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'> = {
    purchaseUnit: 't',
    bagKg: null,
  },
): MaterialPrice => ({
  id: validFrom,
  materialId: 'material',
  priceBeforeIvaCents,
  validFrom,
  ...unit,
});

const dates = (prices: readonly TimelinePrice[]) =>
  prices.map(({ validFrom }) => validFrom);
const shape = (validFrom: readonly string[]) => {
  const { latest, openYears, olderYears, olderCount } = priceTimeline(
    validFrom.map((date) => price(date)),
    TODAY,
  );
  const years = (groups: typeof openYears) =>
    groups.map(({ year, prices }) => [year, dates(prices)]);
  return {
    latest: dates(latest),
    openYears: years(openYears),
    olderYears: years(olderYears),
    olderCount,
  };
};
const flat = (latest: string[]) => ({
  latest,
  openYears: [],
  olderYears: [],
  olderCount: 0,
});

describe('each price of the timeline', () => {
  test('goes newest first, with its status and its change from the price before it', () => {
    const { latest } = priceTimeline(
      [
        price('2026-06-01', 31500),
        price('2027-01-01', 35900),
        price('2026-12-01', 34550),
        price('2026-09-01', 31500),
      ],
      TODAY,
    );
    expect(
      latest.map(({ validFrom, status, change }) => [
        validFrom,
        status,
        change,
      ]),
    ).toEqual([
      ['2027-01-01', 'scheduled', { kind: 'changed', differenceCents: 1350 }],
      ['2026-12-01', 'current', { kind: 'changed', differenceCents: 3050 }],
      ['2026-09-01', 'previous', { kind: 'changed', differenceCents: 0 }],
      ['2026-06-01', 'previous', { kind: 'first' }],
    ]);
  });

  test('gives no amount across a unit change (S5)', () => {
    const { latest } = priceTimeline(
      [
        price('2026-06-01', 330000),
        price('2026-12-01', 24500, { purchaseUnit: 'bag', bagKg: '50' }),
      ],
      TODAY,
    );
    expect(latest.map(({ change }) => change)).toEqual([
      { kind: 'unitChanged' },
      { kind: 'first' },
    ]);
  });

  test('compares the last price shown with the first one collapsed', () => {
    const { openYears } = priceTimeline(
      [
        price('2025-12-01', 100),
        price('2026-01-01', 150),
        price('2026-02-01', 150),
        price('2026-03-01', 150),
        price('2026-12-01', 150),
      ],
      TODAY,
    );
    expect(openYears[0]?.prices.at(-1)?.change).toEqual({
      kind: 'changed',
      differenceCents: 50,
    });
  });
});

describe('what a long history collapses', () => {
  test('nothing with no price, one, or only scheduled ones', () => {
    expect(shape([])).toEqual(flat([]));
    expect(shape(['2026-12-01'])).toEqual(flat(['2026-12-01']));
    expect(shape(['2027-01-01', '2028-01-01'])).toEqual(
      flat(['2028-01-01', '2027-01-01']),
    );
  });

  test('nothing with 3 previous prices, whatever their years', () => {
    const history = [
      '2027-01-01',
      '2026-12-01',
      '2026-06-01',
      '2025-06-01',
      '2024-06-01',
    ];
    expect(shape(history)).toEqual(flat(history));
  });

  test('one over: the year of the fourth previous price collapses', () => {
    expect(
      shape([
        '2027-01-01',
        '2026-12-01',
        '2026-09-01',
        '2026-06-03',
        '2026-03-01',
        '2025-12-31',
      ]),
    ).toEqual({
      latest: ['2027-01-01', '2026-12-01'],
      openYears: [['2026', ['2026-09-01', '2026-06-03', '2026-03-01']]],
      olderYears: [['2025', ['2025-12-31']]],
      olderCount: 1,
    });
  });

  test('a year is never split: it stays open whole', () => {
    expect(
      shape([
        '2026-12-01',
        '2026-01-01',
        '2025-12-31',
        '2025-06-01',
        '2025-01-01',
        '2024-12-31',
        '2024-01-01',
        '2023-01-01',
      ]),
    ).toEqual({
      latest: ['2026-12-01'],
      openYears: [
        ['2026', ['2026-01-01']],
        ['2025', ['2025-12-31', '2025-06-01', '2025-01-01']],
      ],
      olderYears: [
        ['2024', ['2024-12-31', '2024-01-01']],
        ['2023', ['2023-01-01']],
      ],
      olderCount: 3,
    });
  });

  test('many previous prices in one year have no older year to collapse', () => {
    const history = [
      '2026-12-01',
      '2026-05-01',
      '2026-04-01',
      '2026-03-01',
      '2026-02-01',
    ];
    expect(shape(history)).toEqual(flat(history));
  });
});
