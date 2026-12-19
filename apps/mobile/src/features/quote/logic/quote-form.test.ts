import { describe, expect, test } from 'bun:test';

import type { MixDesign } from './mix-design';
import {
  EMPTY_QUOTE_FORM,
  quoteFormReducer,
  quoteProgress,
  readDistance,
  readVolume,
  selectedServices,
  type QuoteForm,
  type QuoteFormAction,
} from './quote-form';

// Example mix design for the tests, not real company data.
const exampleMix: MixDesign = {
  id: 'example-fc-250',
  name: "f'c 250",
  strengthKgCm2: '250',
  slumpCm: '14',
  maxAggregateSizeMm: '19',
};

const formWith = (...actions: QuoteFormAction[]): QuoteForm =>
  actions.reduce(quoteFormReducer, EMPTY_QUOTE_FORM);

const slab = (lengthM: string, widthM: string, thicknessCm: string) => [
  { type: 'setVolumeMode', mode: 'slab' } as const,
  { type: 'setSlabField', field: 'lengthM', text: lengthM } as const,
  { type: 'setSlabField', field: 'widthM', text: widthM } as const,
  { type: 'setSlabField', field: 'thicknessCm', text: thicknessCm } as const,
];

const chooseMix = { type: 'chooseMixDesign', mixDesign: exampleMix } as const;
const direct = (text: string) => ({ type: 'setDirectVolume', text }) as const;
const distance = (text: string) => ({ type: 'setDistance', text }) as const;

describe('quoteFormReducer', () => {
  test('starts empty, in direct m³, with every service off', () => {
    expect(EMPTY_QUOTE_FORM).toEqual({
      mixDesign: null,
      volumeMode: 'direct',
      directVolume: '',
      slab: { lengthM: '', widthM: '', thicknessCm: '' },
      slabStep: 'above',
      services: { pumping: false, fiber: false, waterproofing: false },
      distanceKm: '',
    });
  });

  test('records each field and never changes the previous form', () => {
    const before = formWith();
    const after = quoteFormReducer(before, chooseMix);
    expect(after.mixDesign).toEqual(exampleMix);
    expect(before).toEqual(EMPTY_QUOTE_FORM);

    const form = formWith(
      chooseMix,
      direct('6.5'),
      ...slab('4', '3.2', '12'),
      { type: 'chooseSlabStep', step: 'below' },
      { type: 'setService', service: 'fiber', on: true },
      distance('12'),
    );
    expect(form).toEqual({
      mixDesign: exampleMix,
      volumeMode: 'slab',
      directVolume: '6.5',
      slab: { lengthM: '4', widthM: '3.2', thicknessCm: '12' },
      slabStep: 'below',
      services: { pumping: false, fiber: true, waterproofing: false },
      distanceKm: '12',
    });
  });

  test('turns a service off again', () => {
    const form = formWith(
      { type: 'setService', service: 'pumping', on: true },
      { type: 'setService', service: 'pumping', on: false },
    );
    expect(form.services.pumping).toBe(false);
  });
});

describe('readVolume', () => {
  test('a direct 0.5 m³ step is the quoted volume, with no slab', () => {
    expect(readVolume(formWith(direct('6.5')))).toEqual({
      status: 'ready',
      quoted: { mm3: 6_500_000_000n, m3: '6.5' },
      slab: null,
    });
  });

  test('an empty direct volume is missing with no error', () => {
    expect(readVolume(formWith())).toEqual({
      status: 'missing',
      directError: null,
      slabErrors: {},
    });
  });

  test('a direct 6.3 stays missing and says why', () => {
    expect(readVolume(formWith(direct('6.3')))).toEqual({
      status: 'missing',
      directError: 'notHalfStep',
      slabErrors: {},
    });
  });

  test('a slab shows its exact volume and preselects the step above', () => {
    expect(readVolume(formWith(...slab('4', '3.2', '12')))).toEqual({
      status: 'ready',
      quoted: { mm3: 2_000_000_000n, m3: '2' },
      slab: {
        exact: { mm3: 1_536_000_000n, m3: '1.536' },
        options: [
          { mm3: 1_500_000_000n, m3: '1.5' },
          { mm3: 2_000_000_000n, m3: '2' },
        ],
        hint: 'choose',
      },
    });
  });

  test('the seller can quote the step below instead', () => {
    const reading = readVolume(
      formWith(...slab('4', '3.2', '12'), {
        type: 'chooseSlabStep',
        step: 'below',
      }),
    );
    expect(reading.status === 'ready' && reading.quoted.m3).toBe('1.5');
  });

  test('a slab on a step offers that step only, whatever the seller picked', () => {
    const reading = readVolume(
      formWith(...slab('5', '4', '10'), {
        type: 'chooseSlabStep',
        step: 'below',
      }),
    );
    expect(reading).toEqual({
      status: 'ready',
      quoted: { mm3: 2_000_000_000n, m3: '2' },
      slab: {
        exact: { mm3: 2_000_000_000n, m3: '2' },
        options: [{ mm3: 2_000_000_000n, m3: '2' }],
        hint: 'exact',
      },
    });
  });

  test('a slab below 0.5 m³ offers 0.5 m³ only', () => {
    expect(readVolume(formWith(...slab('1.2', '1', '10')))).toEqual({
      status: 'ready',
      quoted: { mm3: 500_000_000n, m3: '0.5' },
      slab: {
        exact: { mm3: 120_000_000n, m3: '0.12' },
        options: [{ mm3: 500_000_000n, m3: '0.5' }],
        hint: 'belowHalf',
      },
    });
  });

  test('an invalid slab stays missing with the error of each field', () => {
    expect(readVolume(formWith(...slab('4.1255', '3', '0')))).toEqual({
      status: 'missing',
      directError: null,
      slabErrors: { lengthM: 'tooManyDecimals', thicknessCm: 'zero' },
    });
  });

  test('blank slab fields are missing, not errors', () => {
    expect(readVolume(formWith(...slab('4', '', 'x')))).toEqual({
      status: 'missing',
      directError: null,
      slabErrors: { thicknessCm: 'notANumber' },
    });
  });

  test('reads only the mode the seller chose', () => {
    expect(readVolume(formWith(direct('6.5'), ...slab('', '', '')))).toEqual({
      status: 'missing',
      directError: null,
      slabErrors: {},
    });
    const back = formWith(...slab('4', '3.2', '12'), direct('6.5'), {
      type: 'setVolumeMode',
      mode: 'direct',
    });
    expect(readVolume(back)).toEqual({
      status: 'ready',
      quoted: { mm3: 6_500_000_000n, m3: '6.5' },
      slab: null,
    });
  });
});

describe('readDistance', () => {
  test('a positive whole number of km, without leading zeros or spaces', () => {
    expect(readDistance('12')).toEqual({ status: 'ready', km: '12' });
    expect(readDistance(' 012 ')).toEqual({ status: 'ready', km: '12' });
    expect(readDistance('1')).toEqual({ status: 'ready', km: '1' });
  });

  test('empty is missing with no error', () => {
    for (const text of ['', '   ']) {
      expect(readDistance(text)).toEqual({ status: 'missing', error: null });
    }
  });

  test('zero is refused', () => {
    for (const text of ['0', '000']) {
      expect(readDistance(text)).toEqual({ status: 'missing', error: 'zero' });
    }
  });

  test('anything but whole km is refused', () => {
    for (const text of ['doce', '12.5', '12,5', '-3', '1e2', '12 km', '.']) {
      expect(readDistance(text)).toEqual({
        status: 'missing',
        error: 'notAWholeNumber',
      });
    }
  });
});

describe('quoteProgress', () => {
  test('an empty form misses the mix design, the volume and the distance', () => {
    expect(quoteProgress(formWith())).toEqual({
      done: {
        mixDesign: false,
        volume: false,
        services: false,
        distance: false,
      },
      missing: ['mixDesign', 'volume', 'distance'],
    });
  });

  test('with the mix and a valid volume, only the distance is missing', () => {
    expect(quoteProgress(formWith(chooseMix, direct('6.5')))).toEqual({
      done: {
        mixDesign: true,
        volume: true,
        services: false,
        distance: false,
      },
      missing: ['distance'],
    });
  });

  test('services are never missing, and are done once one is on', () => {
    const form = formWith({
      type: 'setService',
      service: 'waterproofing',
      on: true,
    });
    expect(quoteProgress(form)).toEqual({
      done: {
        mixDesign: false,
        volume: false,
        services: true,
        distance: false,
      },
      missing: ['mixDesign', 'volume', 'distance'],
    });
  });

  test('an invalid slab keeps the volume missing', () => {
    const form = formWith(
      chooseMix,
      ...slab('4.1255', '3', '0'),
      distance('12'),
    );
    expect(quoteProgress(form).missing).toEqual(['volume']);
  });

  test('a direct 6.3 keeps the volume missing', () => {
    const form = formWith(chooseMix, direct('6.3'), distance('12'));
    expect(quoteProgress(form).missing).toEqual(['volume']);
  });

  test('an invalid distance keeps the distance missing', () => {
    const form = formWith(chooseMix, direct('6.5'), distance('doce'));
    expect(quoteProgress(form).missing).toEqual(['distance']);
  });

  test('a complete form misses nothing', () => {
    const form = formWith(chooseMix, ...slab('4', '3.2', '12'), distance('12'));
    expect(quoteProgress(form)).toEqual({
      done: {
        mixDesign: true,
        volume: true,
        services: false,
        distance: true,
      },
      missing: [],
    });
  });
});

describe('selectedServices', () => {
  test('lists the services that are on, in screen order', () => {
    expect(selectedServices(formWith())).toEqual([]);
    const form = formWith(
      { type: 'setService', service: 'waterproofing', on: true },
      { type: 'setService', service: 'pumping', on: true },
    );
    expect(selectedServices(form)).toEqual(['pumping', 'waterproofing']);
  });
});
