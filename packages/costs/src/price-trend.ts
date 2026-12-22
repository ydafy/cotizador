import { priceHistory } from './dated-prices';
import type { MaterialPrice } from './material-rows';
import { comparablePrices } from './price-change';

/** The step line of a material's price: each price holds until the next one (S6). */
export interface PriceTrend {
  /**
   * Oldest first and ending with the current price: only the prices that
   * compare with it without interruption (S5).
   */
  points: readonly [MaterialPrice, ...MaterialPrice[]];
  /** The next scheduled price, when it compares with the current one. */
  scheduled: MaterialPrice | null;
  /** An older price in another purchase unit was left out. */
  startsAtUnitChange: boolean;
}

/** The first price dated after `today`, or null. */
export const nextScheduledPrice = (
  prices: readonly MaterialPrice[],
  today: string,
): MaterialPrice | null =>
  priceHistory(prices, today)
    .filter((price) => price.status === 'scheduled')
    .at(-1) ?? null;

/** A material's trend as of `today` (the device's local date), or null with no current price. */
export const priceTrend = (
  prices: readonly MaterialPrice[],
  today: string,
): PriceTrend | null => {
  const [current, ...older] = priceHistory(prices, today).filter(
    (price) => price.status !== 'scheduled',
  );
  if (!current) {
    return null;
  }
  const change = older.findIndex((price) => !comparablePrices(price, current));
  const comparable = change === -1 ? older : older.slice(0, change);
  let points: [MaterialPrice, ...MaterialPrice[]] = [current];
  for (const price of comparable) {
    points = [price, ...points];
  }
  const scheduled = nextScheduledPrice(prices, today);
  return {
    points,
    scheduled:
      scheduled && comparablePrices(scheduled, current) ? scheduled : null,
    startsAtUnitChange: change !== -1,
  };
};

/** Whether a trend draws a line: with one price there is nothing to compare. */
export const drawsLine = (trend: PriceTrend): boolean =>
  trend.points.length > 1;

/**
 * The dates that every line of a list spans, so the lines compare with each
 * other: from the oldest point to the last scheduled price, or to `today`.
 * Null when no trend draws a line.
 */
export const trendSpan = (
  trends: readonly PriceTrend[],
  today: string,
): { from: string; to: string } | null => {
  const drawn = trends.filter(drawsLine);
  if (drawn.length === 0) {
    return null;
  }
  // ISO dates compare as text.
  let from = today;
  let to = today;
  for (const { points, scheduled } of drawn) {
    if (points[0].validFrom < from) {
      from = points[0].validFrom;
    }
    if (scheduled && scheduled.validFrom > to) {
      to = scheduled.validFrom;
    }
  }
  return { from, to };
};
