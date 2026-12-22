import { describe, expect, test } from 'bun:test';

import { priceAge, priceNeedsReview, REVIEW_AFTER_DAYS } from './price-review';

const TODAY = '2026-12-20';

describe('priceNeedsReview', () => {
  test('the provisional limit is 90 days (S4)', () => {
    expect(REVIEW_AFTER_DAYS).toBe(90);
  });

  test.each([
    ['2026-09-22', 89, false],
    ['2026-09-21', 90, false],
    ['2026-09-20', 91, true],
    [TODAY, 0, false],
  ])('a price since %s, %i days old: %p', (validFrom, _days, expected) => {
    expect(priceNeedsReview({ validFrom }, TODAY)).toBe(expected);
  });

  test('a material with no current price always needs it', () => {
    expect(priceNeedsReview(null, TODAY)).toBe(true);
  });
});

describe('priceAge', () => {
  test.each([
    [TODAY, 'days', 0],
    ['2026-12-19', 'days', 1],
    ['2026-12-01', 'days', 19],
    // One whole calendar month turns the days into months, as the artboard.
    ['2026-11-21', 'days', 29],
    ['2026-11-20', 'months', 1],
    ['2026-10-25', 'months', 1],
    ['2026-10-20', 'months', 2],
    ['2026-07-01', 'months', 5],
    ['2025-10-20', 'months', 14],
  ] as const)('since %s: %s, %i', (validFrom, unit, count) => {
    expect(priceAge(validFrom, TODAY)).toEqual({ unit, count });
  });

  test('a month end counts days until the month is whole', () => {
    expect(priceAge('2026-01-31', '2026-02-28')).toEqual({
      unit: 'days',
      count: 28,
    });
    expect(priceAge('2028-02-29', '2028-03-29')).toEqual({
      unit: 'months',
      count: 1,
    });
  });
});
