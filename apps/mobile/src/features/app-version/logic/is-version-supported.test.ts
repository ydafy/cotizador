import { describe, expect, test } from 'bun:test';

import { isVersionSupported } from './is-version-supported';

describe('isVersionSupported', () => {
  test('the minimum itself is supported', () => {
    expect(isVersionSupported('1.4.2', '1.4.2')).toBe(true);
  });

  test('a higher patch, minor or major is supported', () => {
    expect(isVersionSupported('1.4.3', '1.4.2')).toBe(true);
    expect(isVersionSupported('1.5.0', '1.4.9')).toBe(true);
    expect(isVersionSupported('2.0.0', '1.99.99')).toBe(true);
  });

  test('a lower patch, minor or major is not supported', () => {
    expect(isVersionSupported('1.4.1', '1.4.2')).toBe(false);
    expect(isVersionSupported('1.3.9', '1.4.0')).toBe(false);
    expect(isVersionSupported('0.99.99', '1.0.0')).toBe(false);
  });

  test('compares numbers, not text', () => {
    expect(isVersionSupported('1.10.0', '1.9.0')).toBe(true);
    expect(isVersionSupported('1.9.0', '1.10.0')).toBe(false);
  });

  test('a missing minor or patch counts as zero', () => {
    expect(isVersionSupported('1.2', '1.2.0')).toBe(true);
    expect(isVersionSupported('1.2.0', '1.2')).toBe(true);
    expect(isVersionSupported('2', '1.9.9')).toBe(true);
    expect(isVersionSupported('1.2', '1.2.1')).toBe(false);
  });

  test('ignores surrounding whitespace', () => {
    expect(isVersionSupported(' 1.2.3 ', '1.2.3')).toBe(true);
  });

  test('throws on a value that is not a version', () => {
    for (const invalid of [
      '',
      'v1.2.3',
      '1.2.3.4',
      '1.x',
      '1.2.3-beta',
      '-1',
    ]) {
      expect(() => isVersionSupported(invalid, '1.0.0')).toThrow(RangeError);
      expect(() => isVersionSupported('1.0.0', invalid)).toThrow(RangeError);
    }
  });
});
