import { afterEach, describe, expect, test } from 'bun:test';

import {
  isoDateParts,
  localIsoDate,
  parseTypedDate,
  typedDate,
} from './local-date';

const originalTz = process.env.TZ;

afterEach(() => {
  process.env.TZ = originalTz;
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
