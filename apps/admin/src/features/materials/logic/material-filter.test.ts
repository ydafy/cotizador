import { describe, expect, test } from 'bun:test';

import type { Material } from '@cotizador/costs/material-rows';

import {
  filterMaterials,
  materialFilterFromSearch,
  materialFilterOptions,
  materialsSearch,
  searchForFilter,
  searchForMaterial,
  shownFilter,
  type MaterialFilter,
  type MaterialsSearch,
} from './material-filter';

const row = (kind: Material['kind'], needsReview = false) => ({
  material: { kind },
  needsReview,
});

const ROWS = [
  row('cement'),
  row('aggregate'),
  row('aggregate', true),
  row('admixture', true),
];

describe('the filter in the URL', () => {
  test.each<[MaterialFilter, NonNullable<MaterialsSearch['filtro']>]>([
    ['review', 'revisar'],
    ['cement', 'cemento'],
    ['aggregate', 'agregados'],
    ['water', 'agua'],
    ['admixture', 'aditivos'],
    ['fiber', 'fibras'],
    ['other', 'otros'],
  ])('%s is ?filtro=%s, both ways', (filter, filtro) => {
    expect(searchForFilter(filter)).toEqual({ filtro });
    expect(materialsSearch({ filtro })).toEqual({ filtro });
    expect(materialFilterFromSearch({ filtro })).toBe(filter);
  });

  test('Todos has no param', () => {
    expect(searchForFilter('all')).toEqual({});
    expect(materialFilterFromSearch({})).toBe('all');
  });

  test.each<[unknown]>([
    ['todo'],
    ['cement'],
    [''],
    ['toString'],
    [12],
    [null],
    [['agua', 'fibras']],
    [{ a: 1 }],
  ])('an unknown value falls back to Todos: %p', (filtro) => {
    expect(materialsSearch({ filtro })).toEqual({});
    expect(materialFilterFromSearch({ filtro })).toBe('all');
  });

  test('drops the params the page does not have', () => {
    expect(materialsSearch({ filtro: 'agua', otro: '1' })).toEqual({
      filtro: 'agua',
    });
  });
});

describe('the open material in the URL', () => {
  const id = '00000000-0000-4000-8000-b00000000001';

  test('is ?insumo=, next to the filter', () => {
    expect(materialsSearch({ filtro: 'agua', insumo: id })).toEqual({
      filtro: 'agua',
      insumo: id,
    });
    expect(searchForMaterial({ filtro: 'agua' }, id)).toEqual({
      filtro: 'agua',
      insumo: id,
    });
    expect(searchForMaterial({ filtro: 'agua', insumo: id }, null)).toEqual({
      filtro: 'agua',
    });
  });

  test.each<[unknown]>([[undefined], ['']])(
    'nothing is open with %p',
    (insumo) => {
      expect(materialsSearch({ insumo })).toEqual({});
    },
  );

  // The router reads `?insumo=12` as a number. The drawer opens to say that
  // the material is not there, so the value stays, as text.
  test.each<[unknown, string]>([
    ['nada', 'nada'],
    [12, '12'],
    [null, 'null'],
    [false, 'false'],
    [['a', 1], '["a",1]'],
    [{ a: 1 }, '{"a":1}'],
  ])('a malformed id is kept as text: %p', (insumo, text) => {
    expect(materialsSearch({ insumo })).toEqual({ insumo: text });
  });
});

describe('materialFilterOptions', () => {
  test('Todos, Para revisar and the kinds that have materials, with counts', () => {
    expect(materialFilterOptions(ROWS)).toEqual([
      { filter: 'all', count: 4 },
      { filter: 'review', count: 2 },
      { filter: 'cement', count: 1 },
      { filter: 'aggregate', count: 2 },
      { filter: 'admixture', count: 1 },
    ]);
  });

  test('Para revisar stays with 0', () => {
    expect(materialFilterOptions([row('water')])).toEqual([
      { filter: 'all', count: 1 },
      { filter: 'review', count: 0 },
      { filter: 'water', count: 1 },
    ]);
  });
});

describe('filterMaterials', () => {
  test('keeps every one, those to review, or one kind, in order', () => {
    expect(filterMaterials(ROWS, 'all')).toEqual(ROWS);
    expect(filterMaterials(ROWS, 'review')).toEqual(ROWS.slice(2));
    expect(filterMaterials(ROWS, 'aggregate')).toEqual(ROWS.slice(1, 3));
  });

  test('a kind of the URL with no materials shows Todos, which has a chip', () => {
    const options = materialFilterOptions(ROWS);
    expect(shownFilter('fiber', options)).toBe('all');
    expect(shownFilter('review', options)).toBe('review');
    expect(shownFilter('cement', options)).toBe('cement');
  });
});
