import { describe, expect, test } from 'bun:test';

import {
  PHONE_CASES,
  SHORT_NUMBER_FROM_ANOTHER_COUNTRY,
} from '@cotizador/auth/phone-cases';

import { formatPhone, parsePhone } from './phone';

// The panel runs the same table (apps/admin/src/features/auth/logic/phone.test.ts).
describe('parsePhone', () => {
  test.each(PHONE_CASES)('$what: $input', ({ input, e164 }) => {
    expect(parsePhone(input)).toEqual(
      e164 === null ? { ok: false } : { ok: true, e164 },
    );
  });

  // The panel accepts this one: it has no table of countries.
  test('refuses another country with a length that country does not use', () => {
    expect(parsePhone(SHORT_NUMBER_FROM_ANOTHER_COUNTRY)).toEqual({
      ok: false,
    });
  });

  // A route parameter repeated in the URL (?phone=a&phone=b) arrives as an array.
  test('refuses a value that is not a string, such as a repeated route parameter', () => {
    for (const input of [
      ['+525500000001', '+525500000002'],
      undefined,
      null,
      5512345678,
    ]) {
      expect(parsePhone(input)).toEqual({ ok: false });
    }
  });
});

describe('formatPhone', () => {
  test('groups an E.164 number for reading', () => {
    expect(formatPhone('+525500000001')).toBe('+52 55 0000 0001');
    expect(formatPhone('+14155552671')).toBe('+1 415 555 2671');
  });

  test('returns anything it cannot read unchanged', () => {
    expect(formatPhone('hola')).toBe('hola');
  });
});
