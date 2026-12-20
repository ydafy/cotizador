import { describe, expect, test } from 'bun:test';
import { createInstance } from 'i18next';

import esMX from '@/shared/i18n/locales/es-MX.json';

import type { MixDesign } from './mix-design';
import {
  EMPTY_QUOTE_FORM,
  quoteFormReducer,
  type QuoteForm,
  type QuoteFormAction,
} from './quote-form';
import {
  missingLine,
  mixDesignCaption,
  recapRows,
  slabErrorLine,
  summaryDetails,
  summaryHeadline,
} from './quote-text';

// The real es-MX strings, so these tests pin the copy the seller reads.
const i18n = createInstance();
await i18n.init({
  resources: { 'es-MX': { translation: esMX } },
  lng: 'es-MX',
  interpolation: { escapeValue: false },
  initAsync: false,
});
const { t } = i18n;

// Example mix designs for the tests, not real company data.
const exampleMix: MixDesign = {
  id: 'example-fc-250',
  name: "f'c 250",
  strengthKgCm2: '250',
  slumpCm: '14',
  maxAggregateSizeMm: '19',
};
const exampleDecimalMix: MixDesign = {
  id: 'example-fc-250-pump',
  name: "f'c 250 bombeable",
  strengthKgCm2: '250',
  slumpCm: '18',
  maxAggregateSizeMm: '9.5',
};

const formWith = (...actions: QuoteFormAction[]): QuoteForm =>
  actions.reduce(quoteFormReducer, EMPTY_QUOTE_FORM);
const chooseMix = { type: 'chooseMixDesign', mixDesign: exampleMix } as const;
const direct = (text: string) => ({ type: 'setDirectVolume', text }) as const;
const distance = (text: string) => ({ type: 'setDistance', text }) as const;
const slab = (lengthM: string, widthM: string, thicknessCm: string) => [
  { type: 'setVolumeMode', mode: 'slab' } as const,
  { type: 'setSlabField', field: 'lengthM', text: lengthM } as const,
  { type: 'setSlabField', field: 'widthM', text: widthM } as const,
  { type: 'setSlabField', field: 'thicknessCm', text: thicknessCm } as const,
];
const on = (service: 'pumping' | 'fiber' | 'waterproofing') =>
  ({ type: 'setService', service, on: true }) as const;

describe('missingLine', () => {
  test('names the next missing item and how many remain', () => {
    expect(missingLine(t, ['mixDesign', 'volume', 'distance'])).toBe(
      'Falta: diseño de mezcla · 3 datos',
    );
    expect(missingLine(t, ['volume', 'distance'])).toBe(
      'Falta: volumen · 2 datos',
    );
    expect(missingLine(t, ['mixDesign', 'distance'])).toBe(
      'Falta: diseño de mezcla · 2 datos',
    );
  });

  test('names only the item when one remains', () => {
    expect(missingLine(t, ['distance'])).toBe('Falta: distancia');
    expect(missingLine(t, ['volume'])).toBe('Falta: volumen');
    expect(missingLine(t, ['mixDesign'])).toBe('Falta: diseño de mezcla');
  });

  test('is null when nothing is missing', () => {
    expect(missingLine(t, [])).toBeNull();
  });
});

describe('summaryHeadline', () => {
  test('says what is not chosen yet', () => {
    expect(summaryHeadline(t, formWith())).toBe('Sin volumen · sin diseño');
    expect(summaryHeadline(t, formWith(chooseMix))).toBe(
      "Sin volumen · f'c 250",
    );
    expect(summaryHeadline(t, formWith(direct('6.5')))).toBe(
      '6.5 m³ · sin diseño',
    );
  });

  test('shows the quoted volume and the mix design', () => {
    expect(summaryHeadline(t, formWith(chooseMix, direct('6.5')))).toBe(
      "6.5 m³ · f'c 250",
    );
    expect(
      summaryHeadline(t, formWith(chooseMix, ...slab('4', '3.2', '12'))),
    ).toBe("2 m³ · f'c 250");
  });

  test('an invalid volume reads as no volume', () => {
    expect(summaryHeadline(t, formWith(chooseMix, direct('6.3')))).toBe(
      "Sin volumen · f'c 250",
    );
  });
});

describe('summaryDetails', () => {
  test('says when there are no services and no distance', () => {
    expect(summaryDetails(t, formWith())).toBe('Sin servicios');
  });

  test('lists the services in screen order and the distance', () => {
    expect(
      summaryDetails(t, formWith(on('fiber'), on('pumping'), distance('12'))),
    ).toBe('Bombeo · Fibra · 12 km');
    expect(
      summaryDetails(
        t,
        formWith(on('waterproofing'), on('fiber'), on('pumping')),
      ),
    ).toBe('Bombeo · Fibra · Impermeabilizante');
    expect(summaryDetails(t, formWith(distance('012')))).toBe(
      'Sin servicios · 12 km',
    );
  });

  test('leaves out an invalid distance', () => {
    expect(summaryDetails(t, formWith(distance('doce')))).toBe('Sin servicios');
  });
});

describe('recapRows', () => {
  test('marks every required row as missing on an empty form', () => {
    expect(recapRows(t, formWith())).toEqual([
      { key: 'mixDesign', label: 'Diseño', value: null, note: null },
      { key: 'volume', label: 'Volumen', value: null, note: null },
      { key: 'services', label: 'Servicios', value: 'Ninguno', note: null },
      { key: 'distance', label: 'Distancia', value: null, note: null },
    ]);
  });

  test('recaps a complete slab quote with its exact volume', () => {
    const form = formWith(
      chooseMix,
      ...slab('4', '3.2', '12'),
      on('pumping'),
      on('fiber'),
      distance('12'),
    );
    expect(recapRows(t, form)).toEqual([
      {
        key: 'mixDesign',
        label: 'Diseño',
        value: "f'c 250 · Rev. 14 cm",
        note: null,
      },
      {
        key: 'volume',
        label: 'Volumen',
        value: '2 m³',
        note: '(losa de 1.536 m³)',
      },
      {
        key: 'services',
        label: 'Servicios',
        value: 'Bombeo · Fibra',
        note: null,
      },
      { key: 'distance', label: 'Distancia', value: '12 km', note: null },
    ]);
  });

  test('shows the slump as the database stores it, without trailing fractional zeros', () => {
    const mixDesign: MixDesign = {
      ...exampleMix,
      slumpCm: '12.50',
    };
    const rows = recapRows(t, formWith({ type: 'chooseMixDesign', mixDesign }));
    expect(rows[0]).toEqual({
      key: 'mixDesign',
      label: 'Diseño',
      value: "f'c 250 · Rev. 12.5 cm",
      note: null,
    });
  });

  test('a direct volume has no slab note', () => {
    const rows = recapRows(t, formWith(direct('6.5')));
    expect(rows[1]).toEqual({
      key: 'volume',
      label: 'Volumen',
      value: '6.5 m³',
      note: null,
    });
  });
});

describe('mixDesignCaption', () => {
  test('gives f’c, slump and maximum aggregate size with their units', () => {
    expect(mixDesignCaption(t, exampleMix)).toBe(
      "f'c 250 · Rev. 14 cm · TMA 19 mm",
    );
    expect(mixDesignCaption(t, exampleDecimalMix)).toBe(
      "f'c 250 · Rev. 18 cm · TMA 9.5 mm",
    );
  });

  test('drops trailing fractional zeros of the exact text the database gives', () => {
    expect(
      mixDesignCaption(t, {
        ...exampleMix,
        strengthKgCm2: '250.00',
        slumpCm: '12.50',
        maxAggregateSizeMm: '19.0',
      }),
    ).toBe("f'c 250 · Rev. 12.5 cm · TMA 19 mm");
  });
});

describe('slabErrorLine', () => {
  test('names each invalid field with its rule', () => {
    expect(
      slabErrorLine(t, {
        lengthM: 'tooManyDecimals',
        widthM: 'notANumber',
        thicknessCm: 'zero',
      }),
    ).toBe(
      'Largo: usa hasta 3 decimales. Ancho: escribe solo números. Espesor: debe ser mayor que 0.',
    );
    expect(slabErrorLine(t, { thicknessCm: 'tooManyDecimals' })).toBe(
      'Espesor: usa hasta 1 decimal.',
    );
  });

  test('is null with no errors', () => {
    expect(slabErrorLine(t, {})).toBeNull();
  });
});
