import { describe, expect, test } from 'bun:test';

import {
  compareDecimalText,
  formatCents,
  formatDecimalText,
  parsePesosToCents,
  sameDecimalText,
  ungroupThousands,
} from './amounts';

describe('formatCents', () => {
  test('shows whole cents as Mexican pesos with thousands and two decimals', () => {
    expect(formatCents(345000)).toBe('$3,450.00');
    expect(formatCents(24500)).toBe('$245.00');
    expect(formatCents(320050)).toBe('$3,200.50');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(123456789)).toBe('$1,234,567.89');
  });

  test('keeps every digit of the largest safe integer', () => {
    // 2^53 - 1 cents: a float division by 100 would lose the last digits.
    expect(formatCents(Number.MAX_SAFE_INTEGER)).toBe('$90,071,992,547,409.91');
  });

  test('a negative amount keeps its sign before the peso sign', () => {
    expect(formatCents(-1050)).toBe('-$10.50');
  });
});

describe('parsePesosToCents', () => {
  test('reads typed pesos as exact cents', () => {
    expect(parsePesosToCents('3,200.50')).toEqual({ ok: true, cents: 320050 });
    expect(parsePesosToCents('3200.50')).toEqual({ ok: true, cents: 320050 });
    expect(parsePesosToCents('245')).toEqual({ ok: true, cents: 24500 });
    expect(parsePesosToCents('0.1')).toEqual({ ok: true, cents: 10 });
    expect(parsePesosToCents(' $1,234,567.89 ')).toEqual({
      ok: true,
      cents: 123456789,
    });
    expect(parsePesosToCents('0')).toEqual({ ok: true, cents: 0 });
  });

  test('a float-unfriendly amount stays exact', () => {
    // 0.29 * 100 is 28.999999999999996 as a JavaScript float.
    expect(parsePesosToCents('0.29')).toEqual({ ok: true, cents: 29 });
    expect(parsePesosToCents('1.15')).toEqual({ ok: true, cents: 115 });
    expect(parsePesosToCents('4.35')).toEqual({ ok: true, cents: 435 });
  });

  test('an empty field is required', () => {
    expect(parsePesosToCents('')).toEqual({ ok: false, error: 'required' });
    expect(parsePesosToCents('   ')).toEqual({ ok: false, error: 'required' });
  });

  test('more than two decimals is tooManyDecimals', () => {
    expect(parsePesosToCents('3.505')).toEqual({
      ok: false,
      error: 'tooManyDecimals',
    });
  });

  test('anything but digits, grouped thousands and a point is format', () => {
    for (const typed of [
      '-5',
      '3,20',
      '32,00.50',
      '3200,50',
      '1e3',
      'abc',
      '3.',
      '.5',
      '3 200',
      'NaN',
      'Infinity',
    ]) {
      expect(parsePesosToCents(typed)).toEqual({ ok: false, error: 'format' });
    }
  });

  test('more cents than a safe integer holds is tooLarge', () => {
    expect(parsePesosToCents('90071992547409.92')).toEqual({
      ok: false,
      error: 'tooLarge',
    });
    expect(parsePesosToCents('90071992547409.91')).toEqual({
      ok: true,
      cents: Number.MAX_SAFE_INTEGER,
    });
  });
});

describe('formatDecimalText', () => {
  test('groups the thousands of an exact decimal without changing digits', () => {
    expect(formatDecimalText('1550')).toBe('1,550');
    expect(formatDecimalText('1550.125')).toBe('1,550.125');
    expect(formatDecimalText('50')).toBe('50');
    expect(formatDecimalText('42.5')).toBe('42.5');
    expect(formatDecimalText('1234567')).toBe('1,234,567');
  });

  test('text that is not a plain decimal is shown as it came', () => {
    expect(formatDecimalText('1e21')).toBe('1e21');
  });
});

describe('ungroupThousands', () => {
  test('reads back every number as formatDecimalText shows it', () => {
    for (const text of ['50', '1550', '1550.125', '1234567', '1000.5']) {
      expect(ungroupThousands(formatDecimalText(text))).toBe(text);
    }
    expect(ungroupThousands(' 1,550 ')).toBe('1550');
  });

  test('leaves any other comma for the contract to refuse', () => {
    for (const typed of [
      '12,5',
      '15,50',
      '0,350',
      '012,500',
      '1550,125',
      '1,5500',
      '1,,550',
      ',550',
      '1,550,',
      '1.550,125',
      '-1,550',
      '1,550.',
    ]) {
      expect(ungroupThousands(typed)).toBe(typed);
    }
  });
});

describe('sameDecimalText', () => {
  test.each([
    ['50', '50.000', true],
    ['50.5', '50.500', true],
    ['0.5', '00.5', true],
    ['50', '50', true],
    ['50', '42.5', false],
    ['50', '500', false],
    ['50', '50.001', false],
    // A float would read both as the same number.
    ['9007199254740992', '9007199254740993', false],
  ])('%s and %s: %p', (a, b, same) => {
    expect(sameDecimalText(a, b)).toBe(same);
    expect(sameDecimalText(b, a)).toBe(same);
  });
});

test('zeros in the middle of a very long decimal do not freeze the screen', () => {
  const long = `1.${'0'.repeat(50_000)}1`;
  const start = performance.now();
  expect(sameDecimalText(long, '1')).toBe(false);
  expect(sameDecimalText(long, `${long}00`)).toBe(true);
  // Read once per digit it takes a few ms. The pattern /0+$/ took seconds.
  expect(performance.now() - start).toBeLessThan(250);
});

describe('compareDecimalText', () => {
  test.each([
    ['9.5', '10', -1],
    ['100', '20', 1],
    ['12', '12.5', -1],
    ['12.5', '12.45', 1],
    ['12.50', '12.5', 0],
    ['012', '12.0', 0],
    // A float would read both as the same number.
    ['9007199254740992', '9007199254740993', -1],
    ['0.1', '0.10000000000000001', -1],
  ])('%s and %s: %i', (a, b, sign) => {
    expect(Math.sign(compareDecimalText(a, b))).toBe(sign);
    expect(Math.sign(compareDecimalText(b, a))).toBe(sign === 0 ? 0 : -sign);
  });
});
