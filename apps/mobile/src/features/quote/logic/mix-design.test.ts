import { describe, expect, test } from 'bun:test';

import { filterMixDesigns, type MixDesign } from './mix-design';

// Example mix designs for the tests, not real company data.
const design = (
  id: string,
  name: string,
  strengthKgCm2: string,
): MixDesign => ({
  id,
  name,
  strengthKgCm2,
  slumpCm: '14',
  maxAggregateSizeMm: '19',
});

const designs = [
  design('a', "f'c 150", '150'),
  design('b', "f'c 250", '250'),
  design('c', "f'c 250 bombeable", '250'),
  design('d', 'Relleno fluido', '100'),
  design('e', 'Losa rápida', '300'),
];
const ids = (list: MixDesign[]) => list.map((item) => item.id);

describe('filterMixDesigns', () => {
  test('an empty or blank search keeps every design in order', () => {
    expect(ids(filterMixDesigns(designs, ''))).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(ids(filterMixDesigns(designs, '   '))).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  test('matches the name, ignoring case and surrounding spaces', () => {
    expect(ids(filterMixDesigns(designs, '  BOMBEABLE '))).toEqual(['c']);
    expect(ids(filterMixDesigns(designs, "f'c 250"))).toEqual(['b', 'c']);
  });

  test('matches the f’c even when the name does not say it', () => {
    expect(ids(filterMixDesigns(designs, '100'))).toEqual(['d']);
    expect(ids(filterMixDesigns(designs, '300'))).toEqual(['e']);
  });

  test('ignores accents and the typographic apostrophe a phone types', () => {
    expect(ids(filterMixDesigns(designs, 'rapida'))).toEqual(['e']);
    expect(ids(filterMixDesigns(designs, 'f’c 150'))).toEqual(['a']);
  });

  test('gives nothing when no design matches', () => {
    expect(filterMixDesigns(designs, 'zzz')).toEqual([]);
  });
});
