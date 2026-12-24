import { describe, expect, test } from 'bun:test';

import { PHONE_CASES } from './phone-cases';
import { readTypedPhone } from './typed-phone';

describe('readTypedPhone', () => {
  test('drops the separators and the invisible direction marks', () => {
    for (const input of [
      '5512345678',
      ' (55) 1234-5678 ',
      '55.1234/5678',
      '55\u20131234\u20115678',
      '\u202A55\u00A01234\u00A05678\u202C',
    ]) {
      expect(readTypedPhone(input)).toBe('5512345678');
    }
  });

  test('keeps the plus sign of a country code', () => {
    expect(readTypedPhone('(+52) 55 1234 5678')).toBe('+525512345678');
    expect(readTypedPhone('+1 415 555 2671')).toBe('+14155552671');
  });

  test('turns a retired Mexican prefix before 10 digits into +52', () => {
    for (const prefix of ['+52 1', '521', '044', '045']) {
      expect(readTypedPhone(`${prefix} 55 1234 5678`)).toBe('+525512345678');
    }
  });

  test('keeps a retired prefix before any other length, for the app to judge', () => {
    expect(readTypedPhone('044 55 1234 567')).toBe('044551234567');
    expect(readTypedPhone('+52 1 55 1234 56789')).toBe('+52155123456789');
  });

  test('refuses letters, symbols, a misplaced plus sign and an empty text', () => {
    for (const input of [
      '',
      '   ',
      'hola',
      '55 0000 0001x',
      '55 0000 0001 #3',
      '++525512345678',
      '55+1234 5678',
    ]) {
      expect(readTypedPhone(input)).toBeNull();
    }
  });

  test('refuses no number that the apps accept', () => {
    for (const { input, e164 } of PHONE_CASES) {
      if (e164 !== null) {
        expect(readTypedPhone(input)).not.toBeNull();
      }
    }
  });
});
