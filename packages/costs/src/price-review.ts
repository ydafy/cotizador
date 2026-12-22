import { wholeDaysBetween, wholeMonthsBetween } from './local-date';

/**
 * A current price older than this many days needs review. A provisional
 * default until the pilot says otherwise (odd/tasks/admin-costs-screens.md,
 * S4). Change it only here.
 */
export const REVIEW_AFTER_DAYS = 90;

/**
 * Whether a material counts in "Para revisar" as of `today` (the device's
 * local date): it has no current price, or a price older than the limit.
 */
export const priceNeedsReview = (
  current: { validFrom: string } | null,
  today: string,
): boolean =>
  current === null ||
  wholeDaysBetween(current.validFrom, today) > REVIEW_AFTER_DAYS;

/** How long a price has applied: 0 days is a price that starts today. */
export interface PriceAge {
  unit: 'days' | 'months';
  count: number;
}

/**
 * The age of a current price, counted from the date it took effect: in days
 * until one whole calendar month, then in whole months.
 */
export const priceAge = (validFrom: string, today: string): PriceAge => {
  const months = wholeMonthsBetween(validFrom, today);
  return months >= 1
    ? { unit: 'months', count: months }
    : { unit: 'days', count: wholeDaysBetween(validFrom, today) };
};
