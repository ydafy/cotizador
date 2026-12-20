import { describe, expect, test } from 'bun:test';

import {
  calculateSlabVolume,
  halfStepOptions,
  parseDirectVolume,
  type SlabInput,
} from './volume';

const slab = (lengthM: string, widthM: string, thicknessCm: string) =>
  calculateSlabVolume({ lengthM, widthM, thicknessCm });

const slabM3 = (lengthM: string, widthM: string, thicknessCm: string) => {
  const result = slab(lengthM, widthM, thicknessCm);
  if (!result.ok) {
    throw new Error(`expected a volume, got ${JSON.stringify(result.errors)}`);
  }
  return result.volume.m3;
};

const optionsFor = (lengthM: string, widthM: string, thicknessCm: string) => {
  const result = slab(lengthM, widthM, thicknessCm);
  if (!result.ok) {
    throw new Error(`expected a volume, got ${JSON.stringify(result.errors)}`);
  }
  return halfStepOptions(result.volume).map((option) => option.m3);
};

describe('parseDirectVolume', () => {
  test('accepts a 0.5 m³ step and gives its canonical string', () => {
    expect(parseDirectVolume('6.5')).toEqual({
      ok: true,
      volume: { mm3: 6_500_000_000n, m3: '6.5' },
    });
    expect(parseDirectVolume(' 7 ')).toEqual({
      ok: true,
      volume: { mm3: 7_000_000_000n, m3: '7' },
    });
    expect(parseDirectVolume('7.50')).toEqual({
      ok: true,
      volume: { mm3: 7_500_000_000n, m3: '7.5' },
    });
    expect(parseDirectVolume('0.5')).toEqual({
      ok: true,
      volume: { mm3: 500_000_000n, m3: '0.5' },
    });
  });

  test('refuses an empty or blank value', () => {
    for (const input of ['', '   ']) {
      expect(parseDirectVolume(input)).toEqual({ ok: false, error: 'empty' });
    }
  });

  test('refuses what is not a decimal number', () => {
    for (const input of ['abc', '6,5', '-7', '1e3', '6.5.1', '.']) {
      expect(parseDirectVolume(input)).toEqual({
        ok: false,
        error: 'notANumber',
      });
    }
  });

  test('refuses zero', () => {
    for (const input of ['0', '0.0']) {
      expect(parseDirectVolume(input)).toEqual({ ok: false, error: 'zero' });
    }
  });

  test('refuses a volume that is not a 0.5 m³ step', () => {
    for (const input of ['6.3', '0.25', '7.0000000001']) {
      expect(parseDirectVolume(input)).toEqual({
        ok: false,
        error: 'notHalfStep',
      });
    }
  });
});

describe('calculateSlabVolume', () => {
  test('gives the exact volume in m³ (4 × 3.2 m × 12 cm)', () => {
    expect(slab('4', '3.2', '12')).toEqual({
      ok: true,
      volume: { mm3: 1_536_000_000n, m3: '1.536' },
    });
  });

  test('keeps millimetre precision (4.125 × 3 m × 12.5 cm)', () => {
    expect(slabM3('4.125', '3', '12.5')).toBe('1.546875');
  });

  test('trims trailing zeros and accepts surrounding spaces', () => {
    expect(slabM3('5', '4', '10')).toBe('2');
    expect(slabM3('1.2', '1', '10')).toBe('0.12');
    expect(slabM3(' 4.100 ', ' 3 ', ' 10.0 ')).toBe('1.23');
  });

  test('stays exact where floats lose precision', () => {
    // 1.1 * 1.1 * 0.1 is 0.12100000000000001 in floating point.
    expect(slabM3('1.1', '1.1', '10')).toBe('0.121');
    expect(slabM3('999.999', '999.999', '999.9')).toBe('9998980.002009999');
    // Floating point gives 99989998000.2.
    expect(slabM3('99999.999', '99999.999', '999.9')).toBe(
      '99989998000.200009999',
    );
  });

  const valid: SlabInput = { lengthM: '4', widthM: '3.2', thicknessCm: '12' };
  const fieldCases = [
    ['lengthM', 'tooManyDecimals', '4.1255'],
    ['widthM', 'tooManyDecimals', '3.2001'],
    ['thicknessCm', 'tooManyDecimals', '12.55'],
  ] as const;

  for (const field of ['lengthM', 'widthM', 'thicknessCm'] as const) {
    test(`reports each error of ${field}`, () => {
      const cases = [
        ['empty', ''],
        ['empty', '  '],
        ['notANumber', 'abc'],
        ['notANumber', '-4'],
        ['zero', '0'],
        ['zero', '0.000'],
        ...fieldCases
          .filter(([name]) => name === field)
          .map(([, error, input]) => [error, input] as const),
      ] as const;
      for (const [error, input] of cases) {
        expect(calculateSlabVolume({ ...valid, [field]: input })).toEqual({
          ok: false,
          errors: { [field]: error },
        });
      }
    });
  }

  test('reports every invalid field at once', () => {
    expect(slab('', 'abc', '12.55')).toEqual({
      ok: false,
      errors: {
        lengthM: 'empty',
        widthM: 'notANumber',
        thicknessCm: 'tooManyDecimals',
      },
    });
  });
});

describe('halfStepOptions', () => {
  test('offers the step below and the step above an inexact volume', () => {
    expect(optionsFor('4', '3.2', '12')).toEqual(['1.5', '2']);
    expect(optionsFor('4.125', '3', '12.5')).toEqual(['1.5', '2']);
    expect(optionsFor('999.999', '999.999', '999.9')).toEqual([
      '9998980',
      '9998980.5',
    ]);
  });

  test('offers only the volume itself when it is a 0.5 m³ step', () => {
    expect(optionsFor('5', '4', '10')).toEqual(['2']);
    expect(optionsFor('5', '1', '10')).toEqual(['0.5']);
    expect(optionsFor('5', '3', '10')).toEqual(['1.5']);
  });

  test('offers only 0.5 m³ below 0.5 m³', () => {
    expect(optionsFor('1.2', '1', '10')).toEqual(['0.5']);
    expect(optionsFor('0.001', '0.001', '0.1')).toEqual(['0.5']);
  });

  test('gives each option as an exact volume', () => {
    const result = slab('4', '3.2', '12');
    if (!result.ok) {
      throw new Error('expected a volume');
    }
    expect(halfStepOptions(result.volume)).toEqual([
      { mm3: 1_500_000_000n, m3: '1.5' },
      { mm3: 2_000_000_000n, m3: '2' },
    ]);
  });
});
