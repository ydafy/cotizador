import { describe, expect, test } from 'bun:test';

import { materialOverviews } from '@cotizador/costs/material-overview';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';

import {
  failedParts,
  firstName,
  kindCounts,
  materialsToAttend,
  namesToShow,
  priceSteps,
  reasonsApart,
} from './home-summary';

const TODAY = '2026-12-20';

// Invented materials and prices, not partner data.
const material = (
  name: string,
  kind: Material['kind'] = 'aggregate',
  id = name,
): Material => ({ id, name, kind, quantityUnit: 'kg', densityKgPerM3: null });
const price = (
  materialId: string,
  validFrom: string,
  priceBeforeIvaCents: number,
  unit: Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'> = {
    purchaseUnit: 'm3',
    bagKg: null,
  },
): MaterialPrice => ({
  id: `${materialId}-${validFrom}`,
  materialId,
  priceBeforeIvaCents,
  validFrom,
  ...unit,
});
const names = (rows: readonly { material: Material }[]) =>
  rows.map((row) => row.material.name);

const attend = (materials: Material[], prices: MaterialPrice[]) =>
  names(materialsToAttend(materialOverviews(materials, prices, TODAY)));
const latest = (materials: Material[], prices: MaterialPrice[]) => {
  const step = priceSteps(materials, prices, TODAY).latest;
  return step && [step.material.name, step.price.validFrom, step.price.change];
};

test.each([
  ['Laura Méndez', 'Laura'],
  ['Laura', 'Laura'],
  ['  Laura   Méndez ', 'Laura'],
])('the greeting of "%s" says %s', (displayName, name) => {
  expect(firstName(displayName)).toBe(name);
});

test('kindCounts counts each kind that has materials, in the order of the list', () => {
  const overviews = materialOverviews(
    [
      material('Fibra', 'fiber'),
      material('Arena'),
      material('Cemento', 'cement'),
      material('Grava'),
    ],
    [],
    TODAY,
  );
  expect(kindCounts(overviews)).toEqual([
    { kind: 'cement', count: 1 },
    { kind: 'aggregate', count: 2 },
    { kind: 'fiber', count: 1 },
  ]);
  expect(kindCounts([])).toEqual([]);
});

describe('materialsToAttend', () => {
  test('those without a price first, then the older prices, oldest first', () => {
    expect(
      attend(
        [
          material('Arena'),
          material('Cemento', 'cement'),
          material('Curador', 'admixture'),
          material('Grava'),
          material('Agua', 'water'),
        ],
        [
          price('Arena', '2026-08-01', 100),
          price('Cemento', '2026-12-01', 100),
          price('Grava', '2026-05-01', 100),
        ],
      ),
    ).toEqual(['Agua', 'Curador', 'Grava', 'Arena']);
  });

  test('90 days is not old yet, 91 is', () => {
    expect(
      attend(
        [material('Noventa'), material('Noventa y uno')],
        [
          price('Noventa', '2026-09-21', 100),
          price('Noventa y uno', '2026-09-20', 100),
        ],
      ),
    ).toEqual(['Noventa y uno']);
  });

  test('a price that has not started counts as none', () => {
    expect(
      attend([material('Arena')], [price('Arena', '2026-12-21', 100)]),
    ).toEqual(['Arena']);
  });

  test('the same date keeps the order of the list, whatever order they came in', () => {
    const rows = [
      material('Arena'),
      material('Cal', 'other'),
      material('Balastre'),
    ];
    const prices = rows.map(({ id }) => price(id, '2026-06-01', 100));
    const expected = ['Arena', 'Balastre', 'Cal'];
    expect(attend(rows, prices)).toEqual(expected);
    expect(attend(rows.toReversed(), prices.toReversed())).toEqual(expected);
  });
});

describe('namesToShow', () => {
  test.each([
    [['Arena'], { names: ['Arena'], more: 0 }],
    [['Grava', 'Arena'], { names: ['Arena', 'Grava'], more: 0 }],
    [
      ['Grava', 'Árido', 'Cal', 'Arena'],
      { names: ['Arena', 'Árido'], more: 2 },
    ],
  ])('of %j the first two by name', (given, expected) => {
    expect(namesToShow(given.map((name) => material(name)))).toEqual(expected);
  });
});

describe('priceSteps: the latest change', () => {
  test('is the newest price in effect, with its change in cents', () => {
    expect(
      latest(
        [material('Arena'), material('Grava')],
        [
          price('Arena', '2026-12-01', 42000),
          price('Grava', '2026-12-10', 38000),
          price('Grava', '2026-09-01', 36050),
          // Not in effect yet.
          price('Arena', '2026-12-21', 50000),
        ],
      ),
    ).toEqual([
      'Grava',
      '2026-12-10',
      { kind: 'changed', differenceCents: 1950 },
    ]);
  });

  test('includes a price that starts today, and a first one', () => {
    expect(latest([material('Arena')], [price('Arena', TODAY, 42000)])).toEqual(
      ['Arena', TODAY, { kind: 'first' }],
    );
  });

  test('has no amount when the purchase unit changed (S5)', () => {
    expect(
      latest(
        [material('Cemento')],
        [
          price('Cemento', '2026-06-01', 330000),
          price('Cemento', '2026-12-01', 24500, {
            purchaseUnit: 'bag',
            bagKg: '50',
          }),
        ],
      ),
    ).toEqual(['Cemento', '2026-12-01', { kind: 'unitChanged' }]);
  });

  test('two on the same day go by name in Spanish, then by id', () => {
    const rows = [
      material('Grava'),
      material('Árido', 'aggregate', 'b'),
      material('Árido', 'aggregate', 'a'),
    ];
    const prices = rows.map(({ id }) => price(id, '2026-12-01', 100));
    expect(priceSteps(rows, prices, TODAY).latest?.material.id).toBe('a');
    expect(
      priceSteps(rows.toReversed(), prices.toReversed(), TODAY).latest?.material
        .id,
    ).toBe('a');
  });

  test('is none without a price in effect', () => {
    expect(latest([], [])).toBeNull();
    expect(
      latest([material('Arena')], [price('Arena', '2026-12-21', 100)]),
    ).toBeNull();
  });
});

describe('priceSteps: the scheduled prices', () => {
  test('are all of them, soonest first, then by name and id, each against the one before', () => {
    const rows = [
      material('Grava'),
      material('Arena'),
      material('Cemento', 'cement'),
    ];
    const prices = [
      price('Grava', '2027-01-01', 38000),
      price('Arena', '2027-02-01', 44000),
      price('Arena', '2027-01-01', 43000),
      price('Arena', '2026-12-01', 42000),
      price('Cemento', '2026-12-21', 345000),
      price('Cemento', TODAY, 350000),
    ];
    const steps = (materials: Material[], given: MaterialPrice[]) =>
      priceSteps(materials, given, TODAY).scheduled.map((step) => [
        step.material.name,
        step.price.validFrom,
        step.price.change,
      ]);
    const expected: ReturnType<typeof steps> = [
      ['Cemento', '2026-12-21', { kind: 'changed', differenceCents: -5000 }],
      ['Arena', '2027-01-01', { kind: 'changed', differenceCents: 1000 }],
      ['Grava', '2027-01-01', { kind: 'first' }],
      ['Arena', '2027-02-01', { kind: 'changed', differenceCents: 1000 }],
    ];
    expect(steps(rows, prices)).toEqual(expected);
    expect(steps(rows.toReversed(), prices.toReversed())).toEqual(expected);
  });

  test('a scheduled price in another unit has no amount (S5)', () => {
    const { scheduled } = priceSteps(
      [material('Arena')],
      [
        price('Arena', '2026-12-01', 42000),
        price('Arena', '2027-01-01', 28000, { purchaseUnit: 't', bagKg: null }),
      ],
      TODAY,
    );
    expect(scheduled[0]?.price.change).toEqual({ kind: 'unitChanged' });
  });
});

describe('failedParts', () => {
  const ok = { data: {}, error: null, loading: false };
  const loading = { data: null, error: null, loading: true };
  const first = { data: null, error: 'network', loading: false };
  const refresh = { data: {}, error: 'network', loading: false };
  const firstAgain = { ...first, loading: true };
  const refreshAgain = { ...refresh, loading: true };
  test.each([
    ['nothing', ok, ok, []],
    ['nothing while both load', loading, loading, []],
    ['the first load of both at once', first, first, ['all']],
    ['the refresh of both at once', refresh, refresh, ['all']],
    ['only the materials', first, ok, ['materials']],
    ['only the materials so far', first, loading, ['materials']],
    ['only the mix designs', ok, first, ['mixDesigns']],
    [
      'a refresh and a first load apart',
      refresh,
      first,
      ['materials', 'mixDesigns'],
    ],
    ['nothing while both load again', firstAgain, firstAgain, []],
    [
      'nothing while a refresh of both runs again',
      refreshAgain,
      refreshAgain,
      [],
    ],
    ['nothing of the part that loads again', ok, firstAgain, []],
    [
      'only the part that failed again so far',
      first,
      firstAgain,
      ['materials'],
    ],
  ])('tells %s', (_label, materials, mixDesigns, parts) => {
    expect<string[]>(failedParts(materials, mixDesigns)).toEqual(parts);
  });
});

describe('reasonsApart', () => {
  test('a last sentence that both share is said once', () => {
    expect(
      reasonsApart(
        'No hay conexión. Revisa tu internet e intenta de nuevo.',
        'La conexión tardó demasiado. Revisa tu internet e intenta de nuevo.',
      ),
    ).toEqual({
      materials: 'No hay conexión.',
      mixDesigns: 'La conexión tardó demasiado.',
      shared: 'Revisa tu internet e intenta de nuevo.',
    });
  });

  test('with nothing in common each one stays whole', () => {
    expect(
      reasonsApart('No hay conexión. Revisa.', 'Algo salió mal. Intenta.'),
    ).toEqual({
      materials: 'No hay conexión. Revisa.',
      mixDesigns: 'Algo salió mal. Intenta.',
      shared: '',
    });
  });

  test('each part always keeps a reason of its own', () => {
    expect(reasonsApart('Intenta.', 'Algo salió mal. Intenta.')).toEqual({
      materials: 'Intenta.',
      mixDesigns: 'Algo salió mal. Intenta.',
      shared: '',
    });
  });
});
