import { describe, expect, test } from 'bun:test';

import { maskPhone, parsePhone } from './phone';

// The same cases as apps/mobile/src/shared/phone.test.ts: the panel reads a
// typed number as the app does.
describe('parsePhone', () => {
  test('reads a 10-digit Mexican number as +52', () => {
    for (const input of [
      '5512345678',
      '55 1234 5678',
      '(55) 1234-5678',
      ' 55-1234-5678 ',
      '55.1234.5678',
    ]) {
      expect(parsePhone(input)).toEqual({ ok: true, e164: '+525512345678' });
    }
  });

  test('keeps a number typed with +52', () => {
    expect(parsePhone('+52 55 1234 5678')).toEqual({
      ok: true,
      e164: '+525512345678',
    });
  });

  test('accepts the local test numbers', () => {
    expect(parsePhone('55 0000 0001')).toEqual({
      ok: true,
      e164: '+525500000001',
    });
  });

  test('keeps another country typed with its code', () => {
    expect(parsePhone('+1 415 555 2671')).toEqual({
      ok: true,
      e164: '+14155552671',
    });
  });

  test('refuses an empty, short, long or non-numeric entry', () => {
    for (const input of [
      '',
      '   ',
      '551234567',
      '551234567890',
      'hola',
      '55 1234 567a',
      '+52 55 1234 567',
      '+52 55 1234 56789',
      '+0 415 555 2671',
      '+1234567',
      '+1234567890123456',
      '++525512345678',
      '55+1234 5678',
    ]) {
      expect(parsePhone(input)).toEqual({ ok: false });
    }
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
