import { describe, expect, test } from 'bun:test';

import { formatPhone, parsePhone } from './phone';

describe('parsePhone', () => {
  test('reads a 10-digit Mexican number as +52', () => {
    for (const input of [
      '5512345678',
      '55 1234 5678',
      '(55) 1234-5678',
      ' 55-1234-5678 ',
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
    for (const input of ['', '   ', '551234567', '551234567890', 'hola']) {
      expect(parsePhone(input)).toEqual({ ok: false });
    }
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
