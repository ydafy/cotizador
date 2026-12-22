import { describe, expect, test } from 'bun:test';

import { pricedMaterialIds } from './dated-prices';
import {
  availableMaterials,
  loadedMixDesign,
  mixDesignLines,
  mixDesignListItems,
  mixDesignsByStrength,
  mixDesignStrengthGroups,
  parseMixDesignLineRows,
  parseMixDesignRow,
  parseMixDesignRows,
  parseMixMaterialRows,
  parseMixPriceRows,
  type MixDesign,
  type MixDesignLine,
  type MixMaterial,
  type MixMaterialPrice,
} from './mix-design-rows';

// Example rows from the artboard 01-listas-y-detalle, not partner data.
const MIX = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const OTHER_MIX = '8b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e';
const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const SAND = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const WATER = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const ADMIXTURE = '3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f';

const mix = (overrides: Partial<MixDesign> = {}): MixDesign => ({
  id: MIX,
  name: "f'c 250 · Rev. 10 · TMA 19",
  strengthKgCm2: '250',
  slumpCm: '10',
  maxAggregateSizeMm: '19',
  archivedAt: null,
  ...overrides,
});

const materials: MixMaterial[] = [
  { id: WATER, name: 'Agua', kind: 'water', quantityUnit: 'l' },
  {
    id: ADMIXTURE,
    name: 'Aditivo reductor',
    kind: 'admixture',
    quantityUnit: 'l',
  },
  { id: SAND, name: 'Arena de río', kind: 'aggregate', quantityUnit: 'kg' },
  { id: CEMENT, name: 'Cemento CPC 30R', kind: 'cement', quantityUnit: 'kg' },
];

const line = (
  materialId: string,
  quantityPerM3: string,
  mixDesignId = MIX,
): MixDesignLine => ({
  id: `line-${mixDesignId}-${materialId}`,
  mixDesignId,
  materialId,
  quantityPerM3,
});

const lines = [
  line(WATER, '205'),
  line(CEMENT, '330'),
  line(ADMIXTURE, '1.6'),
  line(SAND, '800'),
];

// Cement and water have a current price; sand only a future one; the
// admixture none.
const prices: MixMaterialPrice[] = [
  { materialId: CEMENT, validFrom: '2026-12-01' },
  { materialId: WATER, validFrom: '2026-01-01' },
  { materialId: SAND, validFrom: '2027-01-01' },
];

describe('loadedMixDesign', () => {
  const loaded = { mix: mix(), lines, materials, prices };

  test('is the read of the mix design the screen opened', () => {
    expect(loadedMixDesign(loaded, MIX)).toBe(loaded);
  });

  test('is null while the last read is of another mix design', () => {
    // The route changed in place; the new mix design has not answered yet.
    expect(loadedMixDesign(loaded, OTHER_MIX)).toBeNull();
    expect(loadedMixDesign(undefined, MIX)).toBeNull();
  });
});

describe('row parsers', () => {
  test('a mix design keeps its numbers as exact text', () => {
    expect(
      parseMixDesignRow({
        id: MIX,
        name: 'Mezcla',
        strength_kg_cm2: '250',
        slump_cm: '12.5',
        max_aggregate_size_mm: 9.5,
        archived_at: null,
      }),
    ).toEqual({
      id: MIX,
      name: 'Mezcla',
      strengthKgCm2: '250',
      slumpCm: '12.5',
      maxAggregateSizeMm: '9.5',
      archivedAt: null,
    });
  });

  test('an archived mix design keeps its archive time', () => {
    expect(
      parseMixDesignRows([
        {
          id: MIX,
          name: 'Mezcla',
          strength_kg_cm2: '250',
          slump_cm: '10',
          max_aggregate_size_mm: '19',
          archived_at: '2026-12-18T09:00:00+00:00',
        },
      ])?.[0]?.archivedAt,
    ).toBe('2026-12-18T09:00:00+00:00');
  });

  test('rows the app cannot read are null', () => {
    expect(parseMixDesignRows([{ id: 'nope' }])).toBeNull();
    expect(parseMixDesignRow(null)).toBeNull();
    expect(parseMixDesignLineRows([{ id: MIX }])).toBeNull();
    expect(
      parseMixMaterialRows([{ id: CEMENT, name: 'x', kind: 'sand' }]),
    ).toBeNull();
    expect(parseMixPriceRows([{ material_id: CEMENT }])).toBeNull();
  });

  test('lines, materials and prices map to the app names', () => {
    expect(
      parseMixDesignLineRows([
        {
          id: MIX,
          mix_design_id: OTHER_MIX,
          material_id: CEMENT,
          quantity_per_m3: '330.125',
        },
      ]),
    ).toEqual([
      {
        id: MIX,
        mixDesignId: OTHER_MIX,
        materialId: CEMENT,
        quantityPerM3: '330.125',
      },
    ]);
    expect(
      parseMixMaterialRows([
        { id: CEMENT, name: 'Cemento', kind: 'cement', quantity_unit: 'kg' },
      ]),
    ).toEqual([
      { id: CEMENT, name: 'Cemento', kind: 'cement', quantityUnit: 'kg' },
    ]);
    expect(
      parseMixPriceRows([{ material_id: CEMENT, valid_from: '2026-12-01' }]),
    ).toEqual([{ materialId: CEMENT, validFrom: '2026-12-01' }]);
  });
});

describe('mixDesignLines', () => {
  test('orders a recipe by material kind, then name, and flags each line without a current price', () => {
    expect(
      mixDesignLines(lines, materials, prices, '2026-12-18').map((row) => [
        row.material.name,
        row.line.quantityPerM3,
        row.hasPrice,
      ]),
    ).toEqual([
      ['Cemento CPC 30R', '330', true],
      ['Arena de río', '800', false],
      ['Agua', '205', true],
      ['Aditivo reductor', '1.6', false],
    ]);
  });

  test('a line whose price starts today has a price', () => {
    expect(
      mixDesignLines([line(SAND, '800')], materials, prices, '2027-01-01').map(
        (row) => row.hasPrice,
      ),
    ).toEqual([true]);
  });

  test('skips a line whose material the app did not read', () => {
    expect(
      mixDesignLines(
        [line('9f9f9f9f-9f9f-4f9f-8f9f-9f9f9f9f9f9f', '1')],
        materials,
        prices,
        '2026-12-18',
      ),
    ).toEqual([]);
  });
});

describe('mixDesignListItems', () => {
  test('splits active and archived mix designs, each with its line count and lines without a price', () => {
    const archived = mix({
      id: OTHER_MIX,
      name: "f'c 150",
      archivedAt: '2026-12-18T09:00:00+00:00',
    });
    const result = mixDesignListItems(
      [mix(), archived],
      [...lines, line(CEMENT, '250', OTHER_MIX)],
      materials,
      prices,
      '2026-12-18',
    );
    expect(result.active).toEqual([
      { mix: mix(), lineCount: 4, missingPrices: 2 },
    ]);
    expect(result.archived).toEqual([
      { mix: archived, lineCount: 1, missingPrices: 0 },
    ]);
  });

  test('no mix designs is two empty lists', () => {
    expect(mixDesignListItems([], [], [], [], '2026-12-18')).toEqual({
      active: [],
      archived: [],
    });
  });
});

const named = (
  name: string,
  strengthKgCm2: string,
  slumpCm: string,
): MixDesign => mix({ id: name, name, strengthKgCm2, slumpCm });
const names = (mixes: readonly MixDesign[]) =>
  mixDesignsByStrength(mixes).map(({ name }) => name);

describe('mixDesignsByStrength', () => {
  test("orders by f'c, then slump, as numbers and not as text", () => {
    expect(
      names([
        named('Muro', '1000', '10'),
        named('Losa bombeable', '250', '14'),
        named('Losa', '250', '9.5'),
        named('Firme', '90', '10'),
      ]),
    ).toEqual(['Firme', 'Losa', 'Losa bombeable', 'Muro']);
  });

  test("the same f'c and slump, written in any way, go by name in Spanish", () => {
    expect(
      names([
        named('Zapata', '250', '10'),
        named('Ñandú', '250', '10.0'),
        named('Nube', '250', '10'),
        named('ábaco', '250', '10.00'),
        named('Banqueta', '250', '10'),
      ]),
    ).toEqual(['ábaco', 'Banqueta', 'Nube', 'Ñandú', 'Zapata']);
  });

  test('leaves the list it got as it was', () => {
    const mixes = [named('B', '300', '10'), named('A', '100', '10')];
    mixDesignsByStrength(mixes);
    expect(mixes.map(({ name }) => name)).toEqual(['B', 'A']);
  });
});

const strengthGroups = (mixes: readonly MixDesign[]) =>
  mixDesignStrengthGroups(
    mixDesignListItems(mixDesignsByStrength(mixes), [], [], [], '2026-12-22')
      .active,
  ).map(({ strengthKgCm2, items }) => [
    strengthKgCm2,
    items.map((item) => item.mix.name),
  ]);

describe('mixDesignStrengthGroups', () => {
  test("puts the mix designs of one f'c together, in the order of the list", () => {
    expect(
      strengthGroups([
        named('Muro', '1000', '10'),
        named('Losa bombeable', '250', '14'),
        named('Firme', '90', '10'),
        named('Losa', '250', '12'),
        named('Zapata', '250', '10'),
      ]),
    ).toEqual([
      ['90', ['Firme']],
      ['250', ['Zapata', 'Losa', 'Losa bombeable']],
      ['1000', ['Muro']],
    ]);
  });

  test("the same f'c written in another way is one group, by its first text", () => {
    expect(
      strengthGroups([
        named('Losa', '250.0', '10'),
        named('Trabe', '250', '12'),
        named('Zapata', '0250.00', '14'),
      ]),
    ).toEqual([['250.0', ['Losa', 'Trabe', 'Zapata']]]);
  });

  test('two that a float could not tell apart are two groups', () => {
    expect(
      strengthGroups([
        named('Una', '9007199254740993', '10'),
        named('Otra', '9007199254740992', '10'),
      ]),
    ).toEqual([
      ['9007199254740992', ['Otra']],
      ['9007199254740993', ['Una']],
    ]);
  });

  test('no mix designs is no group', () => {
    expect(strengthGroups([])).toEqual([]);
  });
});

describe('availableMaterials', () => {
  test('lists the materials not in the recipe yet, by name', () => {
    expect(
      availableMaterials(materials, [CEMENT, WATER]).map((m) => m.name),
    ).toEqual(['Aditivo reductor', 'Arena de río']);
  });
});

describe('pricedMaterialIds', () => {
  test('holds the materials with a price on or before today, not a future one', () => {
    expect([...pricedMaterialIds(prices, '2026-12-18')].sort()).toEqual(
      [CEMENT, WATER].sort(),
    );
    expect(pricedMaterialIds(prices, '2027-01-01').has(SAND)).toBe(true);
    expect(pricedMaterialIds([], '2026-12-18').size).toBe(0);
  });
});
