import { afterEach, describe, expect, test } from 'bun:test';

import {
  isoDateParts,
  localDateFromIso,
  localIsoDate,
  msUntilNextLocalMidnight,
  parseTypedDate,
  typedDate,
  wholeDaysBetween,
  wholeMonthsBetween,
} from './local-date';

const originalTz = process.env.TZ;

afterEach(() => {
  // An absent TZ is deleted: assigning undefined would store "undefined".
  if (originalTz === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = originalTz;
  }
});

describe('localIsoDate', () => {
  test("is the device's calendar date, not the UTC one", () => {
    process.env.TZ = 'America/Mexico_City';
    // 20:30 in Mexico City on 18 Dec is already 02:30 on 19 Dec in UTC.
    const evening = new Date('2026-12-19T02:30:00Z');
    expect(evening.toISOString().slice(0, 10)).toBe('2026-12-19');
    expect(localIsoDate(evening)).toBe('2026-12-18');
  });

  test('pads the month and the day', () => {
    process.env.TZ = 'America/Mexico_City';
    expect(localIsoDate(new Date('2027-01-02T18:00:00Z'))).toBe('2027-01-02');
  });

  test('pads a year before 1000 to four digits', () => {
    process.env.TZ = 'UTC';
    expect(localIsoDate(new Date('0999-06-15T12:00:00Z'))).toBe('0999-06-15');
  });
});

describe('msUntilNextLocalMidnight', () => {
  test("is the time left until the device's next calendar day", () => {
    process.env.TZ = 'America/Mexico_City';
    // 23:59:30 in Mexico City on 18 Dec.
    expect(msUntilNextLocalMidnight(new Date('2026-12-19T05:59:30Z'))).toBe(
      30_000,
    );
  });

  test('is a whole day at local midnight', () => {
    process.env.TZ = 'America/Mexico_City';
    expect(msUntilNextLocalMidnight(new Date('2026-12-19T06:00:00Z'))).toBe(
      86_400_000,
    );
  });

  test('follows a day of 23 hours when the clock moves forward', () => {
    process.env.TZ = 'America/New_York';
    // Midnight on 8 Mar 2026, the day New York moves to daylight time.
    expect(msUntilNextLocalMidnight(new Date('2026-03-08T05:00:00Z'))).toBe(
      23 * 3_600_000,
    );
  });
});

describe('typedDate and parseTypedDate', () => {
  test('show an ISO date as day/month/year, as Mexico writes it', () => {
    expect(typedDate('2026-12-18')).toBe('18/12/2026');
    expect(typedDate('2027-01-02')).toBe('02/01/2027');
  });

  test('read day/month/year back to an ISO date', () => {
    expect(parseTypedDate('18/12/2026')).toBe('2026-12-18');
    expect(parseTypedDate(' 2/1/2027 ')).toBe('2027-01-02');
    expect(parseTypedDate('29/02/2028')).toBe('2028-02-29');
  });

  test('keep four digits in a year before 1000, both ways', () => {
    expect(parseTypedDate('01/01/0999')).toBe('0999-01-01');
    expect(typedDate('0999-01-01')).toBe('01/01/0999');
    expect(parseTypedDate(typedDate('0999-01-01'))).toBe('0999-01-01');
  });

  test('keep a year from 0001 to 0099, never 19xx', () => {
    expect(parseTypedDate('01/01/0050')).toBe('0050-01-01');
    expect(parseTypedDate(typedDate('0050-01-01'))).toBe('0050-01-01');
    expect(parseTypedDate('29/02/0096')).toBe('0096-02-29');
    expect(parseTypedDate('29/02/0097')).toBeNull();
  });

  test('refuse a date that does not exist or is not day/month/year', () => {
    for (const typed of [
      '',
      '31/02/2027',
      '29/02/2027',
      '00/01/2027',
      '12/13/2026',
      '2026-12-18',
      '18/12/26',
      '18-12-2026',
      'mañana',
    ]) {
      expect(parseTypedDate(typed)).toBeNull();
    }
  });
});

describe('isoDateParts', () => {
  test('splits an ISO date into the numbers a label shows', () => {
    expect(isoDateParts('2026-12-01')).toEqual({
      day: 1,
      month: 12,
      year: 2026,
    });
  });

  test('is null for text that is not an ISO date', () => {
    expect(isoDateParts('01/12/2026')).toBeNull();
  });
});

describe('localDateFromIso (S12: the date the platform picker shows)', () => {
  test("is that day on the device's calendar, months and days unpadded", () => {
    process.env.TZ = 'America/Mexico_City';
    const date = localDateFromIso('2027-01-02');
    expect(date?.getFullYear()).toBe(2027);
    expect(date?.getMonth()).toBe(0);
    expect(date?.getDate()).toBe(2);
  });

  test('goes back to the same ISO date through localIsoDate', () => {
    for (const tz of [
      'America/Mexico_City',
      'Pacific/Kiritimati',
      'Pacific/Pago_Pago',
    ]) {
      process.env.TZ = tz;
      for (const iso of [
        '2026-12-20',
        '2027-01-02',
        '2028-02-29',
        '0999-06-15',
      ]) {
        const date = localDateFromIso(iso);
        expect(date).not.toBeNull();
        expect(localIsoDate(date ?? new Date(0))).toBe(iso);
      }
    }
  });

  test('is null for text that is not an existing ISO date', () => {
    for (const iso of ['', '20/12/2026', '2027-02-29', '2026-13-01']) {
      expect(localDateFromIso(iso)).toBeNull();
    }
  });
});

describe('localIsoDate of a picked date (S12)', () => {
  test('a late-evening pick stays on its local day, never the UTC one', () => {
    process.env.TZ = 'America/Mexico_City';
    // 23:30 on 20 Dec in Mexico City is 05:30 on 21 Dec in UTC.
    const picked = new Date(2026, 11, 20, 23, 30);
    expect(picked.toISOString().slice(0, 10)).toBe('2026-12-21');
    expect(localIsoDate(picked)).toBe('2026-12-20');
  });
});

describe('wholeDaysBetween', () => {
  test.each([
    ['2026-12-20', '2026-12-20', 0],
    ['2026-12-19', '2026-12-20', 1],
    ['2026-09-21', '2026-12-20', 90],
    ['2025-12-31', '2026-01-01', 1],
    // February has 29 days in 2028 and 28 in 2026.
    ['2028-02-28', '2028-03-01', 2],
    ['2026-02-28', '2026-03-01', 1],
    ['2026-12-21', '2026-12-20', -1],
  ])('from %s to %s is %i', (from, to, days) => {
    expect(wholeDaysBetween(from, to)).toBe(days);
  });

  test('counts calendar days across a clock change, in any time zone', () => {
    for (const zone of ['America/New_York', 'America/Tijuana', 'UTC']) {
      process.env.TZ = zone;
      expect(wholeDaysBetween('2026-03-07', '2026-03-09')).toBe(2);
      expect(wholeDaysBetween('2026-10-31', '2026-11-02')).toBe(2);
    }
  });

  test('refuses text that is not an ISO date', () => {
    expect(() => wholeDaysBetween('20/12/2026', '2026-12-20')).toThrow(
      RangeError,
    );
  });
});

describe('wholeMonthsBetween', () => {
  test.each([
    ['2026-12-20', '2026-12-20', 0],
    ['2026-11-21', '2026-12-20', 0],
    ['2026-11-20', '2026-12-20', 1],
    ['2025-12-20', '2026-12-20', 12],
    ['2025-12-21', '2026-12-20', 11],
    // A month is whole once its day number is reached or passed.
    ['2026-01-31', '2026-02-28', 0],
    ['2026-01-31', '2026-03-01', 1],
    ['2026-08-31', '2026-09-30', 0],
    ['2028-02-29', '2029-02-28', 11],
    ['2028-02-29', '2029-03-01', 12],
  ])('from %s to %s is %i', (from, to, months) => {
    expect(wholeMonthsBetween(from, to)).toBe(months);
  });
});
