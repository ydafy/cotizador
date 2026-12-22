import { describe, expect, test } from 'bun:test';

import type { MaterialPrice } from '@cotizador/costs/material-rows';
import { priceTrend } from '@cotizador/costs/price-trend';

import { TREND_BOX, trendGeometry } from './trend-geometry';

const TODAY = '2026-12-20';

// Invented prices, not partner data.
const price = (
  validFrom: string,
  priceBeforeIvaCents: number,
): MaterialPrice => ({
  id: validFrom,
  materialId: 'material',
  priceBeforeIvaCents,
  purchaseUnit: 't',
  bagKg: null,
  validFrom,
});

const geometry = (
  prices: MaterialPrice[],
  span: { from: string; to: string },
) => {
  const trend = priceTrend(prices, TODAY);
  if (!trend) {
    throw new Error('the fixture has a current price');
  }
  return trendGeometry(trend, span, TODAY);
};

const { left, right, end, top, bottom } = TREND_BOX;

describe('trendGeometry', () => {
  test('holds each price until the next one, with x proportional to the days', () => {
    // 200 days: the second price starts on day 100 and today is day 200.
    const from = '2026-06-03';
    const middle = '2026-09-11';
    const drawn = geometry([price(from, 100), price(middle, 200)], {
      from,
      to: '2026-12-20',
    });
    const half = ((left + right) / 2).toFixed(1);
    expect(drawn.past).toBe(
      `M${left.toFixed(1)} ${bottom.toFixed(1)} H${half} V${top.toFixed(1)} H${right.toFixed(1)}`,
    );
    expect(drawn.current).toEqual({ x: Number(half), y: top });
    expect(drawn.todayX).toBe(right);
    expect(drawn.scheduled).toBeNull();
  });

  test('the highest price is at the top, the lowest at the bottom, the rest in proportion', () => {
    const drawn = geometry(
      [
        price('2026-06-03', 200),
        price('2026-08-03', 100),
        price('2026-10-03', 150),
      ],
      { from: '2026-06-03', to: TODAY },
    );
    expect(drawn.past).toContain(`M${left.toFixed(1)} ${top.toFixed(1)}`);
    expect(drawn.past).toContain(`V${bottom.toFixed(1)}`);
    expect(drawn.current.y).toBe((top + bottom) / 2);
  });

  test('equal prices make a flat line at half height', () => {
    const drawn = geometry(
      [price('2026-06-03', 100), price('2026-10-03', 100)],
      { from: '2026-06-03', to: TODAY },
    );
    expect(drawn.current.y).toBe((top + bottom) / 2);
  });

  test('a scheduled price continues the line after today, apart from the past', () => {
    const drawn = geometry(
      [
        price('2026-06-03', 100),
        price('2026-12-01', 150),
        price('2027-01-01', 200),
      ],
      { from: '2026-06-03', to: '2027-01-01' },
    );
    expect(drawn.past.endsWith(`H${right.toFixed(1)}`)).toBe(true);
    expect(drawn.scheduled).toEqual({
      line: `M${right.toFixed(1)} ${((top + bottom) / 2).toFixed(1)} V${top.toFixed(1)} H${end.toFixed(1)}`,
      x: right,
      y: top,
    });
    expect(drawn.todayX).toBeLessThan(right);
    expect(drawn.todayX).toBeGreaterThan(drawn.current.x);
  });
});
