import { describe, expect, test } from 'bun:test';

import type { SetupSummary } from './setup-progress';

import { pendingCaption, pendingTarget, stepDetail } from './setup-card';

const summary = (overrides: Partial<SetupSummary>): SetupSummary => ({
  materialCount: 0,
  withoutPriceCount: 0,
  activeMixDesignCount: 0,
  latestPriceChange: null,
  ...overrides,
});

describe('stepDetail (S4: what each step of the setup card says)', () => {
  test('no material: insumos none yet, precios waits for them, mezclas none yet', () => {
    const empty = summary({});
    expect(stepDetail('materials', empty)).toEqual({
      key: 'materialsNone',
      count: 0,
    });
    expect(stepDetail('prices', empty)).toEqual({
      key: 'pricesWaiting',
      count: 0,
    });
    expect(stepDetail('mixDesigns', empty)).toEqual({
      key: 'mixDesignsNone',
      count: 0,
    });
  });

  test('materials saved: one and many', () => {
    expect(stepDetail('materials', summary({ materialCount: 1 }))).toEqual({
      key: 'materialsSavedOne',
      count: 1,
    });
    expect(stepDetail('materials', summary({ materialCount: 12 }))).toEqual({
      key: 'materialsSavedMany',
      count: 12,
    });
  });

  test('prices missing: one and many, and none missing', () => {
    expect(
      stepDetail(
        'prices',
        summary({ materialCount: 12, withoutPriceCount: 1 }),
      ),
    ).toEqual({ key: 'pricesMissingOne', count: 1 });
    expect(
      stepDetail(
        'prices',
        summary({ materialCount: 12, withoutPriceCount: 2 }),
      ),
    ).toEqual({ key: 'pricesMissingMany', count: 2 });
    expect(stepDetail('prices', summary({ materialCount: 12 }))).toEqual({
      key: 'pricesDone',
      count: 0,
    });
  });

  test('active mix designs: one and many', () => {
    expect(
      stepDetail('mixDesigns', summary({ activeMixDesignCount: 1 })),
    ).toEqual({ key: 'mixDesignsSavedOne', count: 1 });
    expect(
      stepDetail('mixDesigns', summary({ activeMixDesignCount: 5 })),
    ).toEqual({ key: 'mixDesignsSavedMany', count: 5 });
  });
});

describe('pendingTarget (S5: the row opens the fix)', () => {
  test('exactly one: that one', () => {
    expect(pendingTarget({ count: 1, names: ['Agua'], id: 'm-water' })).toEqual(
      { kind: 'one', id: 'm-water' },
    );
  });

  test('more than one: the list', () => {
    expect(
      pendingTarget({ count: 2, names: ['Agua', 'Arena'], id: null }),
    ).toEqual({ kind: 'list' });
  });
});

describe('pendingCaption (S5: the names under a pending item)', () => {
  test('every name shown: nothing more', () => {
    expect(
      pendingCaption({ count: 2, names: ['Agua', 'Arena'], id: null }),
    ).toEqual({ names: ['Agua', 'Arena'], more: 0 });
  });

  test('more than the names shown: how many more', () => {
    expect(
      pendingCaption({ count: 5, names: ['Agua', 'Arena'], id: null }),
    ).toEqual({ names: ['Agua', 'Arena'], more: 3 });
  });
});
