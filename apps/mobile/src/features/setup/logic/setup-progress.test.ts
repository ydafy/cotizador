import { describe, expect, test } from 'bun:test';

import {
  canAdvance,
  initialView,
  inSetupMode,
  nextView,
  pendingItems,
  previousStep,
  setupMode,
  setupProgress,
  setupStep,
  setupSummary,
  stepMarks,
  stepNumber,
  type PendingFacts,
  type SetupFacts,
} from './setup-progress';

// Example materials and dates from the artboard 02-asistente, not partner data.
const TODAY = '2026-12-18';
const cement = { id: 'm-cement', name: 'Cemento CPC 40' };
const sand = { id: 'm-sand', name: 'Arena de río' };
const price = (materialId: string, validFrom: string) => ({
  materialId,
  validFrom,
});
const activeMix = { id: 'x-250', archivedAt: null };
const archivedMix = { id: 'x-200', archivedAt: '2026-12-10T18:00:00Z' };

const facts = (overrides: Partial<SetupFacts>): SetupFacts => ({
  materials: [],
  prices: [],
  mixDesigns: [],
  ...overrides,
});

describe('setupStep (S12: the step comes from the data)', () => {
  test('no material is step 1, materials, even with mix designs', () => {
    expect(setupStep(facts({}), TODAY)).toBe('materials');
    expect(setupStep(facts({ mixDesigns: [activeMix] }), TODAY)).toBe(
      'materials',
    );
  });

  test('a material without any price is step 2, prices', () => {
    expect(
      setupStep(
        facts({
          materials: [cement, sand],
          prices: [price(cement.id, '2026-12-01')],
          mixDesigns: [activeMix],
        }),
        TODAY,
      ),
    ).toBe('prices');
  });

  test('a material whose only price is scheduled ("Programado") counts as without a price', () => {
    expect(
      setupStep(
        facts({
          materials: [cement],
          prices: [price(cement.id, '2026-12-19')],
          mixDesigns: [activeMix],
        }),
        TODAY,
      ),
    ).toBe('prices');
  });

  test('a price dated today is current', () => {
    expect(
      setupStep(
        facts({
          materials: [cement],
          prices: [price(cement.id, TODAY)],
          mixDesigns: [activeMix],
        }),
        TODAY,
      ),
    ).toBe('complete');
  });

  test('a price of a material the list does not hold prices nothing', () => {
    expect(
      setupStep(
        facts({
          materials: [cement],
          prices: [price(sand.id, '2026-12-01')],
        }),
        TODAY,
      ),
    ).toBe('prices');
  });

  test('every material priced and no mix design is step 3, mix designs', () => {
    expect(
      setupStep(
        facts({
          materials: [cement],
          prices: [price(cement.id, '2026-12-01')],
        }),
        TODAY,
      ),
    ).toBe('mixDesigns');
  });

  test('only archived mix designs is still step 3', () => {
    expect(
      setupStep(
        facts({
          materials: [cement],
          prices: [price(cement.id, '2026-12-01')],
          mixDesigns: [archivedMix],
        }),
        TODAY,
      ),
    ).toBe('mixDesigns');
  });

  test('every material priced and an active mix design is complete', () => {
    expect(
      setupStep(
        facts({
          materials: [cement, sand],
          prices: [
            price(cement.id, '2026-12-01'),
            price(sand.id, '2026-06-03'),
          ],
          mixDesigns: [archivedMix, activeMix],
        }),
        TODAY,
      ),
    ).toBe('complete');
  });

  test('the same data on the day a scheduled price takes effect moves on', () => {
    const scheduledOnly = facts({
      materials: [cement],
      prices: [price(cement.id, '2026-12-19')],
      mixDesigns: [activeMix],
    });
    expect(setupStep(scheduledOnly, '2026-12-18')).toBe('prices');
    expect(setupStep(scheduledOnly, '2026-12-19')).toBe('complete');
  });
});

describe('setupSummary (the home summary, S12)', () => {
  test('nothing entered: zeros and no price change', () => {
    expect(setupSummary(facts({}), TODAY)).toEqual({
      materialCount: 0,
      withoutPriceCount: 0,
      activeMixDesignCount: 0,
      latestPriceChange: null,
    });
  });

  test('counts materials, those without a current price, and active mix designs', () => {
    const summary = setupSummary(
      facts({
        materials: [cement, sand, { id: 'm-water', name: 'Agua' }],
        prices: [
          price(cement.id, '2026-12-01'),
          // Sand only has a scheduled price: it counts as without one.
          price(sand.id, '2027-01-01'),
        ],
        mixDesigns: [activeMix, archivedMix],
      }),
      TODAY,
    );
    expect(summary.materialCount).toBe(3);
    expect(summary.withoutPriceCount).toBe(2);
    expect(summary.activeMixDesignCount).toBe(1);
  });

  test('the latest price change is the newest price in effect, never a scheduled one', () => {
    const summary = setupSummary(
      facts({
        materials: [cement, sand],
        prices: [
          price(cement.id, '2026-06-03'),
          price(cement.id, '2026-12-01'),
          price(sand.id, '2026-11-15'),
          price(sand.id, '2027-01-01'),
        ],
      }),
      TODAY,
    );
    expect(summary.latestPriceChange).toEqual({
      materialName: 'Cemento CPC 40',
      validFrom: '2026-12-01',
    });
  });

  test('two changes on the same day: the first material by name', () => {
    const summary = setupSummary(
      facts({
        materials: [cement, sand],
        prices: [price(cement.id, '2026-12-01'), price(sand.id, '2026-12-01')],
      }),
      TODAY,
    );
    expect(summary.latestPriceChange).toEqual({
      materialName: 'Arena de río',
      validFrom: '2026-12-01',
    });
  });

  test('only scheduled prices: no price change yet', () => {
    expect(
      setupSummary(
        facts({
          materials: [cement],
          prices: [price(cement.id, '2027-01-01')],
        }),
        TODAY,
      ).latestPriceChange,
    ).toBeNull();
  });
});

describe('setupProgress', () => {
  const summary = {
    materialCount: 2,
    withoutPriceCount: 0,
    activeMixDesignCount: 1,
    latestPriceChange: null,
  };

  test('checks materials, then prices, then mix designs', () => {
    expect(setupProgress({ ...summary, materialCount: 0 })).toBe('materials');
    expect(setupProgress({ ...summary, withoutPriceCount: 1 })).toBe('prices');
    expect(setupProgress({ ...summary, activeMixDesignCount: 0 })).toBe(
      'mixDesigns',
    );
    expect(setupProgress(summary)).toBe('complete');
  });
});

describe('inSetupMode (S5: setup lasts while there is no active mix design)', () => {
  test('no mix design is setup mode, even with every material priced', () => {
    const summary = setupSummary(
      facts({
        materials: [cement, sand],
        prices: [price(cement.id, '2026-12-01'), price(sand.id, '2026-12-01')],
      }),
      TODAY,
    );
    expect(inSetupMode(summary)).toBe(true);
  });

  test('one active mix design ends setup mode, even with materials without a price', () => {
    const summary = setupSummary(
      facts({
        materials: [cement, sand],
        prices: [price(cement.id, '2027-01-01')],
        mixDesigns: [activeMix],
      }),
      TODAY,
    );
    expect(summary.withoutPriceCount).toBe(2);
    expect(inSetupMode(summary)).toBe(false);
  });

  test('only archived mix designs is still setup mode', () => {
    const summary = setupSummary(
      facts({
        materials: [cement],
        prices: [price(cement.id, '2026-12-01')],
        mixDesigns: [archivedMix],
      }),
      TODAY,
    );
    expect(inSetupMode(summary)).toBe(true);
  });
});

describe('setupMode (S4: what the home reports to the tab bar)', () => {
  const noMix = setupSummary(facts({ materials: [cement] }), TODAY);
  const withMix = setupSummary(
    facts({ materials: [cement], mixDesigns: [activeMix] }),
    TODAY,
  );

  test('before the first answer it is checking', () => {
    expect(setupMode(null, false)).toBe('checking');
  });

  test('a first read that failed is failed', () => {
    expect(setupMode(null, true)).toBe('failed');
  });

  test('no active mix design is setup, one is ready', () => {
    expect(setupMode(noMix, false)).toBe('setup');
    expect(setupMode(withMix, false)).toBe('ready');
  });

  test('a failed refresh keeps the mode of the last answer', () => {
    expect(setupMode(noMix, true)).toBe('setup');
    expect(setupMode(withMix, true)).toBe('ready');
  });
});

const mix = (id: string, name: string, archivedAt: string | null = null) => ({
  id,
  name,
  archivedAt,
});
const line = (mixDesignId: string, materialId: string) => ({
  mixDesignId,
  materialId,
});
const pending = (overrides: Partial<PendingFacts>): PendingFacts => ({
  materials: [],
  prices: [],
  mixDesigns: [],
  lines: [],
  ...overrides,
});

describe('pendingItems (S5: "Necesita tu atención")', () => {
  const water = { id: 'm-water', name: 'Agua' };
  const gravel = { id: 'm-gravel', name: 'Grava 3/4' };

  test('every material priced: nothing pending', () => {
    expect(
      pendingItems(
        pending({
          materials: [cement],
          prices: [price(cement.id, '2026-12-01')],
          mixDesigns: [mix('x-250', "f'c 250")],
          lines: [line('x-250', cement.id)],
        }),
        TODAY,
      ),
    ).toEqual({
      materialsWithoutPrice: { count: 0, names: [], id: null },
      mixDesignsWithoutPrice: { count: 0, names: [], id: null },
    });
  });

  test('one material without a price: its name', () => {
    expect(
      pendingItems(
        pending({
          materials: [cement, sand],
          prices: [price(cement.id, '2026-12-01')],
        }),
        TODAY,
      ).materialsWithoutPrice,
    ).toEqual({ count: 1, names: ['Arena de río'], id: sand.id });
  });

  test('three materials without a price: the count and the first two names', () => {
    expect(
      pendingItems(
        pending({
          materials: [cement, sand, water, gravel],
          prices: [price(cement.id, '2026-12-01')],
        }),
        TODAY,
      ).materialsWithoutPrice,
    ).toEqual({ count: 3, names: ['Agua', 'Arena de río'], id: null });
  });

  test('a material whose only price is scheduled has no current price', () => {
    const scheduledOnly = pending({
      materials: [cement],
      prices: [price(cement.id, '2026-12-19')],
    });
    expect(pendingItems(scheduledOnly, TODAY).materialsWithoutPrice).toEqual({
      count: 1,
      names: ['Cemento CPC 40'],
      id: cement.id,
    });
    expect(
      pendingItems(scheduledOnly, '2026-12-19').materialsWithoutPrice,
    ).toEqual({
      count: 0,
      names: [],
      id: null,
    });
  });

  test('active mix designs that use a material without a price: the count and the first name', () => {
    expect(
      pendingItems(
        pending({
          materials: [cement, sand],
          prices: [price(cement.id, '2026-12-01')],
          mixDesigns: [
            mix('x-300', "f'c 300"),
            mix('x-250', "f'c 250"),
            mix('x-200', "f'c 200"),
            mix('x-150', "f'c 150", '2026-12-10T18:00:00Z'),
          ],
          lines: [
            line('x-300', cement.id),
            line('x-300', sand.id),
            line('x-250', sand.id),
            line('x-200', cement.id),
            // Archived: it does not count.
            line('x-150', sand.id),
          ],
        }),
        TODAY,
      ).mixDesignsWithoutPrice,
    ).toEqual({ count: 2, names: ["f'c 250"], id: null });
  });

  test('one active mix design that uses a material without a price: its id, to open it', () => {
    expect(
      pendingItems(
        pending({
          materials: [cement, sand],
          prices: [price(cement.id, '2026-12-01')],
          mixDesigns: [mix('x-300', "f'c 300"), mix('x-250', "f'c 250")],
          lines: [line('x-300', cement.id), line('x-250', sand.id)],
        }),
        TODAY,
      ).mixDesignsWithoutPrice,
    ).toEqual({ count: 1, names: ["f'c 250"], id: 'x-250' });
  });
});

describe('the wizard steps', () => {
  const empty = {
    materialCount: 0,
    withoutPriceCount: 0,
    activeMixDesignCount: 0,
    latestPriceChange: null,
  };
  const oneMaterial = { ...empty, materialCount: 1, withoutPriceCount: 1 };

  test('"Siguiente" on step 1 waits for the first material', () => {
    expect(canAdvance('materials', empty)).toBe(false);
    expect(canAdvance('materials', oneMaterial)).toBe(true);
  });

  test('step 2 moves on with a material still without a price (saved without one, S12)', () => {
    expect(canAdvance('prices', oneMaterial)).toBe(true);
    expect(canAdvance('prices', empty)).toBe(false);
  });

  test('step 3 finishes only with an active mix design', () => {
    expect(canAdvance('mixDesigns', oneMaterial)).toBe(false);
    expect(
      canAdvance('mixDesigns', { ...oneMaterial, activeMixDesignCount: 1 }),
    ).toBe(true);
  });

  test('next and previous', () => {
    expect(nextView('materials')).toBe('prices');
    expect(nextView('prices')).toBe('mixDesigns');
    expect(nextView('mixDesigns')).toBe('done');
    expect(previousStep('materials')).toBeNull();
    expect(previousStep('prices')).toBe('materials');
    expect(previousStep('mixDesigns')).toBe('prices');
  });

  test('the wizard opens at the derived step, or on "Configuración lista" when complete', () => {
    expect(initialView('materials')).toBe('materials');
    expect(initialView('prices')).toBe('prices');
    expect(initialView('mixDesigns')).toBe('mixDesigns');
    expect(initialView('complete')).toBe('done');
  });

  test('step numbers for "Paso N de 3"', () => {
    expect(stepNumber('materials')).toBe(1);
    expect(stepNumber('prices')).toBe(2);
    expect(stepNumber('mixDesigns')).toBe(3);
  });

  test('marks: the viewed step is current, a step whose data is there is done', () => {
    expect(stepMarks(oneMaterial, 'prices')).toEqual({
      materials: 'done',
      prices: 'current',
      mixDesigns: 'pending',
    });
    expect(stepMarks(empty, 'materials')).toEqual({
      materials: 'current',
      prices: 'pending',
      mixDesigns: 'pending',
    });
    expect(
      stepMarks(
        { ...oneMaterial, withoutPriceCount: 0, activeMixDesignCount: 1 },
        'done',
      ),
    ).toEqual({ materials: 'done', prices: 'done', mixDesigns: 'done' });
    expect(
      stepMarks({ ...oneMaterial, activeMixDesignCount: 1 }, 'done'),
    ).toEqual({ materials: 'done', prices: 'pending', mixDesigns: 'done' });
  });
});
