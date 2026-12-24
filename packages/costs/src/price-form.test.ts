import { describe, expect, test } from 'bun:test';

import { materialId } from '@cotizador/contracts/materials';

import copy from './es-MX.json';
import {
  EARLIEST_PRICE_DATE,
  emptyPriceForm,
  priceFieldError,
  priceFormSchema,
} from './price-form';

const CEMENT = materialId.parse('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f');
const schema = priceFormSchema(CEMENT);

// Example values from the artboard 01-listas-y-detalle, not partner data.
const bag = {
  price: '3,200.50',
  purchaseUnit: 'bag',
  bagKg: '50',
  validFrom: '02/01/2027',
};

// The insert body as plain data, so the tests compare it without the brands.
const body = (values: unknown): Record<string, unknown> => ({
  ...schema.parse(values),
});

const issues = (values: unknown) => {
  const parsed = schema.safeParse(values);
  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('emptyPriceForm', () => {
  test("starts on the device's date, typed as day/month/year", () => {
    expect(emptyPriceForm('2026-12-18')).toEqual({
      price: '',
      purchaseUnit: '',
      bagKg: '',
      validFrom: '18/12/2026',
    });
  });
});

describe('priceFormSchema', () => {
  test('gives the insert body: exact cents, the unit, the bag kg as text and the ISO date', () => {
    expect(body(bag)).toEqual({
      material_id: CEMENT,
      price_before_iva_cents: 320050,
      purchase_unit: 'bag',
      bag_kg: '50',
      valid_from: '2027-01-02',
    });
  });

  test('a unit other than a bag sends no bag kg, whatever the hidden field holds', () => {
    expect(body({ ...bag, purchaseUnit: 't', bagKg: '50' })).toEqual({
      material_id: CEMENT,
      price_before_iva_cents: 320050,
      purchase_unit: 't',
      bag_kg: null,
      valid_from: '2027-01-02',
    });
  });

  test('a price of zero is valid, for water from the plant own well', () => {
    expect(body({ ...bag, price: '0' }).price_before_iva_cents).toBe(0);
  });

  test('the empty form asks for a price and a unit', () => {
    expect(issues(emptyPriceForm('2026-12-18'))).toEqual([
      ['price', 'priceRequired'],
      ['purchaseUnit', 'unitRequired'],
    ]);
  });

  test('a price that is not pesos with up to two decimals says why', () => {
    expect(issues({ ...bag, price: '3,20' })).toEqual([
      ['price', 'priceFormat'],
    ]);
    expect(issues({ ...bag, price: '3.505' })).toEqual([
      ['price', 'priceTooManyDecimals'],
    ]);
    expect(issues({ ...bag, price: '90071992547409.92' })).toEqual([
      ['price', 'priceTooLarge'],
    ]);
  });

  test('the kg of a bag typed with its thousands grouped is the same number', () => {
    expect(body({ ...bag, bagKg: '1,000.5' }).bag_kg).toBe('1000.5');
  });

  test('a bag needs its kg, a positive decimal', () => {
    expect(issues({ ...bag, bagKg: '' })).toEqual([['bagKg', 'bagKgRequired']]);
    expect(issues({ ...bag, bagKg: '0' })).toEqual([
      ['bagKg', 'bagKgNotPositive'],
    ]);
    expect(issues({ ...bag, bagKg: '50,5' })).toEqual([
      ['bagKg', 'bagKgFormat'],
    ]);
    expect(issues({ ...bag, bagKg: '42.1234' })).toEqual([
      ['bagKg', 'bagKgTooManyDecimals'],
    ]);
  });

  test('a date that does not exist is dateInvalid', () => {
    expect(issues({ ...bag, validFrom: '31/02/2027' })).toEqual([
      ['validFrom', 'dateInvalid'],
    ]);
  });

  test('a date before 2020 is dateTooEarly, and its message names the first day', () => {
    expect(body({ ...bag, validFrom: '01/01/2020' }).valid_from).toBe(
      EARLIEST_PRICE_DATE,
    );
    // The last one is the year typed by hand with its digits in disorder.
    for (const validFrom of ['31/12/2019', '20/12/0202']) {
      expect(issues({ ...bag, validFrom })).toEqual([
        ['validFrom', 'dateTooEarly'],
      ]);
    }
    expect(EARLIEST_PRICE_DATE).toBe('2020-01-01');
    expect(copy.materials.priceFormErrors).toHaveProperty(
      'dateTooEarly',
      'Usa una fecha desde el 1 de enero de 2020.',
    );
  });

  test.each([
    ['', 'dateInvalid'],
    ['20/12/0202', 'dateTooEarly'],
  ])(
    'every wrong field is told at once, with the date %p',
    (validFrom, date) => {
      const price = ['price', 'priceRequired'];
      expect(
        issues({ price: '', purchaseUnit: '', bagKg: '', validFrom }),
      ).toEqual([price, ['purchaseUnit', 'unitRequired'], ['validFrom', date]]);
      expect(
        issues({ price: '', purchaseUnit: 'bag', bagKg: '', validFrom }),
      ).toEqual([price, ['validFrom', date], ['bagKg', 'bagKgRequired']]);
      expect(
        issues({ price: '', purchaseUnit: 't', bagKg: '', validFrom }),
      ).toEqual([price, ['validFrom', date]]);
    },
  );

  test('without a unit nothing goes out, whatever the kg field holds', () => {
    expect(issues({ ...bag, purchaseUnit: '' })).toEqual([
      ['purchaseUnit', 'unitRequired'],
    ]);
  });
});

describe('priceFieldError', () => {
  test('a known message is its copy key, an unknown one is unknownField', () => {
    expect(priceFieldError(undefined)).toBeNull();
    expect(priceFieldError('bagKgRequired')).toBe('bagKgRequired');
    expect(priceFieldError('nope')).toBe('unknownField');
  });
});
