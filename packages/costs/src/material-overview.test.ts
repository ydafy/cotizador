import { describe, expect, test } from 'bun:test';

import type { MaterialKind } from '@cotizador/contracts/materials';

import { materialOverviews } from './material-overview';
import type { Material, MaterialPrice } from './material-rows';

const TODAY = '2026-12-20';

const material = (name: string, kind: MaterialKind): Material => ({
  id: name,
  name,
  kind,
  quantityUnit: 'kg',
  densityKgPerM3: null,
});

// Invented prices, not partner data.
const price = (
  materialId: string,
  validFrom: string,
  priceBeforeIvaCents: number,
): MaterialPrice => ({
  id: `${materialId}-${validFrom}`,
  materialId,
  priceBeforeIvaCents,
  purchaseUnit: 'm3',
  bagKg: null,
  validFrom,
});

describe('materialOverviews', () => {
  test('orders by kind as MATERIAL_KINDS, then by name in Spanish', () => {
    const materials = [
      material('Zeolita', 'other'),
      material('Fibra metálica', 'fiber'),
      material('Ácido', 'admixture'),
      material('Retardante', 'admixture'),
      material('acelerante', 'admixture'),
      material('Agua', 'water'),
      material('Ñame', 'aggregate'),
      material('Nogal', 'aggregate'),
      material('Oro', 'aggregate'),
      material('Cemento', 'cement'),
    ];
    const before = [...materials];
    expect(
      materialOverviews(materials, [], TODAY).map((row) => row.material.name),
    ).toEqual([
      'Cemento',
      'Nogal',
      'Ñame',
      'Oro',
      'Agua',
      'acelerante',
      'Ácido',
      'Retardante',
      'Fibra metálica',
      'Zeolita',
    ]);
    expect(materials).toEqual(before);
  });

  test('gives each material its own prices: current, next scheduled, trend and review', () => {
    const [sand, gravel] = materialOverviews(
      [material('Grava', 'aggregate'), material('Arena', 'aggregate')],
      [
        price('Arena', '2027-02-01', 45000),
        price('Arena', '2027-01-01', 44000),
        price('Arena', '2026-12-01', 42000),
        price('Arena', '2026-06-01', 39500),
        price('Grava', '2026-09-20', 48000),
      ],
      TODAY,
    );
    expect(sand?.material.name).toBe('Arena');
    expect(sand?.current?.priceBeforeIvaCents).toBe(42000);
    expect(sand?.scheduled?.validFrom).toBe('2027-01-01');
    expect(sand?.trend?.points).toHaveLength(2);
    expect(sand?.needsReview).toBe(false);
    expect(gravel?.current?.priceBeforeIvaCents).toBe(48000);
    expect(gravel?.scheduled).toBeNull();
    expect(gravel?.needsReview).toBe(true);
  });

  test('a material with only a scheduled price has no current one and needs review', () => {
    const [row] = materialOverviews(
      [material('Agua', 'water')],
      [price('Agua', '2027-01-01', 3800)],
      TODAY,
    );
    expect(row?.current).toBeNull();
    expect(row?.trend).toBeNull();
    expect(row?.scheduled?.priceBeforeIvaCents).toBe(3800);
    expect(row?.needsReview).toBe(true);
  });
});
