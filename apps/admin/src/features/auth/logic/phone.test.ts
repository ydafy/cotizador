import { describe, expect, test } from 'bun:test';

import {
  PHONE_CASES,
  SHORT_NUMBER_FROM_ANOTHER_COUNTRY,
} from '@cotizador/auth/phone-cases';

import { maskPhone, parsePhone } from './phone';

// The mobile app runs the same table: the panel reads a typed number as the app
// does.
describe('parsePhone', () => {
  test.each(PHONE_CASES)('$what: $input', ({ input, e164 }) => {
    expect(parsePhone(input)).toEqual(
      e164 === null ? { ok: false } : { ok: true, e164 },
    );
  });

  // The mobile app refuses this one: only it knows the length of each country.
  test('accepts another country by its shape, without checking its length', () => {
    expect(parsePhone(SHORT_NUMBER_FROM_ANOTHER_COUNTRY)).toEqual({
      ok: true,
      e164: '+1415555267',
    });
  });
});

describe('maskPhone', () => {
  test('hides the middle of a Mexican number, as the code screen shows it', () => {
    expect(maskPhone('+525512344821')).toBe('+52 55 •••• 4821');
  });

  test('shows only the last 4 digits of a number from another country', () => {
    expect(maskPhone('+14155552671')).toBe('•••• 2671');
  });
});
