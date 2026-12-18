import { describe, expect, test } from 'bun:test';

import {
  basisPoints,
  cents,
  exactDecimal,
  nonNegativeCents,
} from './primitives';

describe('cents', () => {
  test('accepts safe integers, negative ones included', () => {
    expect(cents.parse(0) as number).toBe(0);
    expect(cents.parse(123_456) as number).toBe(123_456);
    expect(cents.parse(-500) as number).toBe(-500);
    expect(cents.parse(Number.MAX_SAFE_INTEGER) as number).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });

  test.each([
    1.5,
    0.1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    '100',
    null,
  ])('rejects %p', (value) => {
    expect(cents.safeParse(value).success).toBe(false);
  });
});

describe('nonNegativeCents', () => {
  test('accepts zero and positive integers', () => {
    expect(nonNegativeCents.parse(0) as number).toBe(0);
    expect(nonNegativeCents.parse(25_000) as number).toBe(25_000);
  });

  test.each([-1, 1.5, '25000'])('rejects %p', (value) => {
    expect(nonNegativeCents.safeParse(value).success).toBe(false);
  });
});

describe('basisPoints', () => {
  test('accepts integers, negative ones included', () => {
    expect(basisPoints.parse(1_500) as number).toBe(1_500);
    expect(basisPoints.parse(0) as number).toBe(0);
    expect(basisPoints.parse(-250) as number).toBe(-250);
  });

  test.each([12.5, Number.NaN, '100', undefined])('rejects %p', (value) => {
    expect(basisPoints.safeParse(value).success).toBe(false);
  });
});

describe('exactDecimal', () => {
  const positive = exactDecimal({ maxScale: 3 }).brand<'TestPositive'>();
  const withZero = exactDecimal({
    maxScale: 2,
    allowZero: true,
  }).brand<'TestWithZero'>();

  test.each([
    ['350', '350'],
    ['0.5', '0.5'],
    ['1.25', '1.25'],
    ['007', '7'],
    ['1.250', '1.25'],
    ['2.000', '2'],
    ['  12.5 ', '12.5'],
    ['123456789012345678901234.125', '123456789012345678901234.125'],
  ])('normalizes %p to %p and keeps a string', (input, expected) => {
    const parsed = positive.parse(input);
    expect(typeof parsed).toBe('string');
    expect(parsed as string).toBe(expected);
  });

  test.each([
    [1.25, 'a JavaScript number'],
    [350, 'an integer JavaScript number'],
    ['NaN', 'NaN'],
    ['Infinity', 'Infinity'],
    ['1e3', 'an exponent'],
    ['1E-2', 'a negative exponent'],
    ['-1', 'a negative'],
    ['+1', 'a sign'],
    ['', 'an empty string'],
    ['   ', 'only spaces'],
    ['.5', 'no integer digit'],
    ['5.', 'no fraction digit'],
    ['1,5', 'a decimal comma'],
    ['1 000', 'a space inside'],
    ['0x10', 'hexadecimal'],
    ['1.2345', 'more decimals than the maximum'],
    ['0', 'zero'],
    ['0.000', 'zero with decimals'],
    [null, 'null'],
  ])('rejects %p (%s)', (input) => {
    expect(positive.safeParse(input).success).toBe(false);
  });

  test('reports a code, not UI copy', () => {
    const tooPrecise = positive.safeParse('1.2345');
    expect(tooPrecise.success).toBe(false);
    expect(tooPrecise.error?.issues[0]?.message).toBe(
      'decimal_too_many_decimals',
    );

    const malformed = positive.safeParse('1e3');
    expect(malformed.error?.issues[0]?.message).toBe('decimal_format');

    const zero = positive.safeParse('0');
    expect(zero.error?.issues[0]?.message).toBe('decimal_not_positive');
  });

  test('accepts zero when allowed and still rejects negatives', () => {
    expect(withZero.parse('0') as string).toBe('0');
    expect(withZero.parse('0.00') as string).toBe('0');
    expect(withZero.safeParse('-0.5').success).toBe(false);
    expect(withZero.safeParse('0.125').success).toBe(false);
  });

  test('rejects a negative maximum scale', () => {
    expect(() => exactDecimal({ maxScale: -1 })).toThrow();
    expect(() => exactDecimal({ maxScale: 1.5 })).toThrow();
  });

  test('a zero maximum scale accepts only whole numbers', () => {
    const whole = exactDecimal({ maxScale: 0 }).brand<'TestWhole'>();
    expect(whole.parse('250') as string).toBe('250');
    expect(whole.parse('250.0') as string).toBe('250');
    expect(whole.safeParse('250.5').success).toBe(false);
  });
});
