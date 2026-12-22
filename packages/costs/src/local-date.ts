// Calendar dates for prices (S4). A price takes effect on a date, and the
// owner thinks in the plant's local day, so "today" is the device's calendar
// date, never the UTC one (odd/tasks/costs-mix-designs.md, L6 and L10).

const pad = (value: number): string => String(value).padStart(2, '0');
// An ISO date and the typed one always carry four digits of year: 0999.
const padYear = (value: number): string => String(value).padStart(4, '0');

/** The device's local calendar date of `now`, as YYYY-MM-DD. */
export const localIsoDate = (now: Date): string =>
  `${padYear(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

/**
 * The milliseconds from `now` to the start of the device's next calendar day,
 * when a screen left open moves its "today" (a 23 or 25 hour day included).
 */
export const msUntilNextLocalMidnight = (now: Date): number => {
  const next = new Date(now.getTime());
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The numbers of an ISO date, for a label such as "1 dic 2026", or null. */
export const isoDateParts = (
  iso: string,
): { day: number; month: number; year: number } | null => {
  const match = ISO_DATE.exec(iso);
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
};

/** An ISO date as the owner types it: day/month/year, "18/12/2026". */
export const typedDate = (iso: string): string => {
  const parts = isoDateParts(iso);
  return parts
    ? `${pad(parts.day)}/${pad(parts.month)}/${padYear(parts.year)}`
    : '';
};

const TYPED_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/** A typed day/month/year as an ISO date, or null when that day does not exist. */
export const parseTypedDate = (typed: string): string | null => {
  const match = TYPED_DATE.exec(typed.trim());
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  // A UTC date rolls 31/02 over to March; a day that rolls over does not
  // exist. setUTCFullYear keeps years 0 to 99, which Date.UTC reads as 19xx.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${padYear(year)}-${pad(month)}-${pad(day)}`;
};

/**
 * An ISO date as a Date on that day of the device's calendar, for the
 * platform date picker (S12), or null when that day does not exist. It sits
 * at local noon, so no clock change at midnight moves it to another day, and
 * it never goes through UTC: `localIsoDate` gives the same ISO date back.
 */
export const localDateFromIso = (iso: string): Date | null => {
  const parts = isoDateParts(iso);
  if (!parts) {
    return null;
  }
  const { year, month, day } = parts;
  // setFullYear keeps years 0 to 99, which the Date constructor reads as 19xx.
  const date = new Date(2000, 0, 1, 12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const requireIsoDate = (iso: string) => {
  const parts = isoDateParts(iso);
  if (!parts) {
    throw new RangeError(`Not an ISO date: ${iso}`);
  }
  return parts;
};

// The calendar day as a number. UTC serves only as a calendar where every day
// has 24 hours: the date never came from a local time, so no zone is involved.
const dayNumber = (iso: string): number => {
  const { year, month, day } = requireIsoDate(iso);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime() / DAY_MS;
};

/** The calendar days from one ISO date to another, negative when `to` is earlier. */
export const wholeDaysBetween = (from: string, to: string): number =>
  dayNumber(to) - dayNumber(from);

/**
 * The whole calendar months from one ISO date to a later one. A month is
 * whole once its day number is reached: from 31 Jan, 28 Feb is 0 and 1 Mar is 1.
 */
export const wholeMonthsBetween = (from: string, to: string): number => {
  const start = requireIsoDate(from);
  const end = requireIsoDate(to);
  const months = (end.year - start.year) * 12 + (end.month - start.month);
  return end.day < start.day ? months - 1 : months;
};
