import { priceHistory, type PriceStatus } from './dated-prices';
import type { MaterialPrice } from './material-rows';
import { priceChange, type PriceChange } from './price-change';

/** One step of a material's history. */
export interface TimelinePrice extends MaterialPrice {
  status: PriceStatus;
  /** From the price before it, also when that one is collapsed. */
  change: PriceChange;
}

/** The previous prices that took effect in one year, newest first. */
export interface TimelineYear {
  year: string;
  prices: TimelinePrice[];
}

/** A material's history, newest first in every list. */
export interface PriceTimeline {
  /** Of a long history, the scheduled prices and the current one; of a short one, every price. */
  latest: TimelinePrice[];
  /** The recent years of a long history. Empty in a short one. */
  openYears: TimelineYear[];
  /** The years that start collapsed. A history is long when it has any. */
  olderYears: TimelineYear[];
  /** How many prices `olderYears` holds. */
  olderCount: number;
}

/**
 * The previous prices that a long history keeps in sight (05-a-fichas-con-
 * tendencia.html, frame 2b). A year stays whole, so more can show.
 */
const RECENT_PREVIOUS_PRICES = 3;

const byYear = (prices: readonly TimelinePrice[]): TimelineYear[] => {
  const years: TimelineYear[] = [];
  for (const price of prices) {
    const year = price.validFrom.slice(0, 4);
    const last = years.at(-1);
    if (last?.year === year) {
      last.prices.push(price);
    } else {
      years.push({ year, prices: [price] });
    }
  }
  return years;
};

/** The history of one material as of `today` (the device's local date). */
export const priceTimeline = (
  prices: readonly MaterialPrice[],
  today: string,
): PriceTimeline => {
  const history = priceHistory(prices, today);
  const steps = history.map((price, index): TimelinePrice => ({
    ...price,
    change: priceChange(price, history[index + 1] ?? null),
  }));

  const openYears: TimelineYear[] = [];
  const olderYears: TimelineYear[] = [];
  let openCount = 0;
  let olderCount = 0;
  for (const group of byYear(
    steps.filter(({ status }) => status === 'previous'),
  )) {
    if (openCount < RECENT_PREVIOUS_PRICES) {
      openYears.push(group);
      openCount += group.prices.length;
    } else {
      olderYears.push(group);
      olderCount += group.prices.length;
    }
  }
  return olderCount === 0
    ? { latest: steps, openYears: [], olderYears: [], olderCount: 0 }
    : {
        latest: steps.filter(({ status }) => status !== 'previous'),
        openYears,
        olderYears,
        olderCount,
      };
};
