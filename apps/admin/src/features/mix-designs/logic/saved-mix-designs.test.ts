import { describe, expect, test } from 'bun:test';

import type {
  MixDesign,
  MixDesignLine,
} from '@cotizador/costs/mix-design-rows';

import { withSavedMixDesigns } from './saved-mix-designs';

// Invented mix designs, not partner data.
const mix = (id: string, name = id): MixDesign => ({
  id,
  name,
  strengthKgCm2: '250',
  slumpCm: '12',
  maxAggregateSizeMm: '19',
  archivedAt: null,
});
const line = (mixDesignId: string, materialId: string): MixDesignLine => ({
  id: `${mixDesignId}-${materialId}`,
  mixDesignId,
  materialId,
  quantityPerM3: '1',
});
const READ = {
  mixes: [mix('losa'), mix('firme')],
  lines: [line('losa', 'agua'), line('firme', 'agua'), line('losa', 'cemento')],
  materials: ['unchanged'],
};

describe('what this page saved over its last read', () => {
  test('an edit takes the place of the mix design and of its lines', () => {
    const edited = { mix: mix('losa', 'Losa'), lines: [line('losa', 'arena')] };
    expect(withSavedMixDesigns(READ, new Map([['losa', edited]]))).toEqual({
      mixes: [edited.mix, mix('firme')],
      lines: [line('firme', 'agua'), line('losa', 'arena')],
      materials: ['unchanged'],
    });
  });

  test('a new one is added', () => {
    const added = { mix: mix('trabe'), lines: [line('trabe', 'agua')] };
    const { mixes, lines } = withSavedMixDesigns(
      READ,
      new Map([['trabe', added]]),
    );
    expect(mixes.map(({ id }) => id)).toEqual(['losa', 'firme', 'trabe']);
    expect(lines).toEqual([...READ.lines, ...added.lines]);
  });

  test('an archive keeps the lines of the read', () => {
    const archived = { ...mix('losa'), archivedAt: '2026-12-22' };
    expect(
      withSavedMixDesigns(READ, new Map([['losa', { mix: archived }]])),
    ).toEqual({ ...READ, mixes: [archived, mix('firme')] });
  });

  test('nothing saved changes nothing', () => {
    expect(withSavedMixDesigns(READ, new Map())).toEqual(READ);
  });
});
