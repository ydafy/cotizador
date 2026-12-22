import { afterEach, describe, expect, test } from 'bun:test';

import { materialId } from '@cotizador/contracts/materials';
import { priceFormSchema } from '@cotizador/costs/price-form';

import { pickedValidFrom, validFromPickerDate } from './price-date';

const CEMENT = materialId.parse('6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f');
const schema = priceFormSchema(CEMENT);

// Example values from the artboard 01-listas-y-detalle, not partner data.
const bag = {
  price: '3,200.50',
  purchaseUnit: 'bag',
  bagKg: '50',
  validFrom: '02/01/2027',
};

describe('the date picker and the validFrom field (S12)', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTz;
    }
  });

  test('a picked date becomes the day/month/year the schema reads, padded', () => {
    process.env.TZ = 'America/Mexico_City';
    expect(pickedValidFrom(new Date(2027, 0, 2, 9, 0))).toBe('02/01/2027');
    expect(
      schema.parse({
        ...bag,
        validFrom: pickedValidFrom(new Date(2027, 0, 2)),
      }),
    ).toMatchObject({ valid_from: '2027-01-02' });
  });

  test('a late-evening pick keeps its local day', () => {
    process.env.TZ = 'America/Mexico_City';
    expect(pickedValidFrom(new Date(2026, 11, 20, 23, 30))).toBe('20/12/2026');
  });

  test('the picker opens on the date the field holds', () => {
    process.env.TZ = 'America/Mexico_City';
    const date = validFromPickerDate('02/01/2027', '2026-12-20');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
      2027, 0, 2,
    ]);
    expect(pickedValidFrom(date)).toBe('02/01/2027');
  });

  test('the picker opens on today when the field holds no valid date', () => {
    process.env.TZ = 'America/Mexico_City';
    const date = validFromPickerDate('31/02/2027', '2026-12-20');
    expect(pickedValidFrom(date)).toBe('20/12/2026');
  });
});
