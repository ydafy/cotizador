import { describe, expect, test } from 'bun:test';

import type {
  MixDesignLine,
  MixMaterial,
} from '@cotizador/costs/mix-design-rows';

import {
  draftLines,
  firstInvalid,
  lineAfterRemoval,
  pickableByKind,
} from './mix-draft';

// Invented materials and quantities, not partner data.
const material = (
  id: string,
  kind: MixMaterial['kind'],
  name = id,
): MixMaterial => ({ id, name, kind, quantityUnit: 'kg' });
const MATERIALS = [
  material('fibra', 'fiber'),
  material('grava', 'aggregate', 'Grava'),
  material('cemento', 'cement'),
  material('arena', 'aggregate', 'Arena'),
  material('agua', 'water'),
];
const line = (materialId: string): MixDesignLine => ({
  id: `line-${materialId}`,
  mixDesignId: 'losa',
  materialId,
  quantityPerM3: '1.50',
});

describe('the materials beside the recipe (S4)', () => {
  test('go by kind in the order of a mix sheet, then by name', () => {
    expect(
      pickableByKind(MATERIALS, []).map(({ kind, materials }) => [
        kind,
        materials.map(({ id }) => id),
      ]),
    ).toEqual([
      ['cement', ['cemento']],
      ['aggregate', ['arena', 'grava']],
      ['water', ['agua']],
      ['fiber', ['fibra']],
    ]);
  });

  test('are the ones the recipe does not have, and a kind with none goes away', () => {
    expect(
      pickableByKind(MATERIALS, ['cemento', 'arena', 'fibra']).map(
        ({ kind, materials }) => [kind, materials.map(({ id }) => id)],
      ),
    ).toEqual([
      ['aggregate', ['grava']],
      ['water', ['agua']],
    ]);
    expect(
      pickableByKind(
        MATERIALS,
        MATERIALS.map(({ id }) => id),
      ),
    ).toEqual([]);
  });
});

describe('the lines a form opens with', () => {
  test('are in the order of the detail', () => {
    expect(
      draftLines([line('agua'), line('grava'), line('cemento')], MATERIALS).map(
        ({ materialId }) => materialId,
      ),
    ).toEqual(['cemento', 'grava', 'agua']);
  });

  // A save deletes the lines it does not name.
  test('keep one whose material was not read, at the end', () => {
    expect(
      draftLines([line('nuevo'), line('agua')], MATERIALS).map(
        ({ materialId }) => materialId,
      ),
    ).toEqual(['agua', 'nuevo']);
  });
});

describe('the line that takes the focus when one is removed', () => {
  test.each([
    ['the one that takes its place', 0, 'b'],
    ['the one that takes its place', 1, 'c'],
    ['the one before the last', 2, 'b'],
  ])('%s: %i', (_label, removed, next) => {
    expect(lineAfterRemoval(['a', 'b', 'c'], removed)).toBe(next);
  });

  test('none after the only one', () => {
    expect(lineAfterRemoval(['a'], 0)).toBeNull();
  });
});

describe('the first field with an error, as the page shows them', () => {
  const error = { message: 'x' };

  test.each([
    [{ lines: [error], slump: error, name: error }, 'name'],
    [{ maxAggregateSize: error, slump: error }, 'slump'],
    [{ strength: error, lines: [error] }, 'strength'],
    [{ maxAggregateSize: error }, 'maxAggregateSize'],
  ] as const)('%p: %p', (errors, field) => {
    expect(firstInvalid(errors)).toEqual({ field });
  });

  test('then the lines, by their place', () => {
    expect(
      firstInvalid({ lines: [undefined, undefined, error, error] }),
    ).toEqual({ line: 2 });
  });

  test('or that there is none', () => {
    expect(firstInvalid({ lines: { message: 'linesEmpty' } })).toEqual({
      field: 'lines',
    });
    expect(firstInvalid({})).toBeNull();
  });
});
