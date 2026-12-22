import { describe, expect, test } from 'bun:test';

import {
  newMaterialInput,
  newMaterialPriceInput,
} from '@cotizador/contracts/materials';
import { mixDesignInput } from '@cotizador/contracts/mix-designs';

import type { Material, MaterialPrice } from './material-rows';
import type { MixDesign, MixDesignLine } from './mix-design-rows';
import {
  materialNameKey,
  unansweredArchive,
  unansweredMaterialSave,
  unansweredMixDesignSave,
  unansweredPriceSave,
} from './unanswered-save';

const CEMENT = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
const SAND = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';

// Invented prices and materials, not partner data.
const sentPrice = (unit: object = { purchase_unit: 't' }) =>
  newMaterialPriceInput.parse({
    material_id: CEMENT,
    price_before_iva_cents: 345000,
    valid_from: '2026-12-20',
    ...unit,
  });
const storedPrice = (changes: Partial<MaterialPrice> = {}): MaterialPrice => ({
  id: 'stored',
  materialId: CEMENT,
  priceBeforeIvaCents: 345000,
  purchaseUnit: 't',
  bagKg: null,
  validFrom: '2026-12-20',
  ...changes,
});

const bag = (bagKg: string) => storedPrice({ purchaseUnit: 'bag', bagKg });

describe('a price saved with no answer (S8)', () => {
  test('the same price on that day is saved, and is the row read', () => {
    const row = storedPrice();
    expect(
      unansweredPriceSave(sentPrice(), [
        storedPrice({ id: 'older', validFrom: '2026-12-01' }),
        row,
      ]),
    ).toEqual({ kind: 'saved', row });
  });

  test('the kg of a bag compare as exact decimals', () => {
    const sent = sentPrice({ purchase_unit: 'bag', bag_kg: '42.5' });
    expect(unansweredPriceSave(sent, [bag('42.500')])).toEqual({
      kind: 'saved',
      row: bag('42.500'),
    });
    expect(unansweredPriceSave(sent, [bag('42.501')])).toEqual({
      kind: 'taken',
    });
  });

  test.each<[string, Partial<MaterialPrice>]>([
    ['one cent more', { priceBeforeIvaCents: 345001 }],
    ['another unit', { purchaseUnit: 'kg' }],
    ['a bag', { purchaseUnit: 'bag', bagKg: '50' }],
  ])('something else on that day is taken: %s', (_label, changes) => {
    expect(unansweredPriceSave(sentPrice(), [storedPrice(changes)])).toEqual({
      kind: 'taken',
    });
  });

  test("no price on that day is not saved, whatever another material's is", () => {
    expect(unansweredPriceSave(sentPrice(), [])).toEqual({ kind: 'notSaved' });
    expect(
      unansweredPriceSave(sentPrice(), [
        storedPrice({ validFrom: '2026-12-19' }),
        storedPrice({ materialId: SAND }),
      ]),
    ).toEqual({ kind: 'notSaved' });
  });

  test('a read that failed too leaves it unknown', () => {
    expect(unansweredPriceSave(sentPrice(), null)).toEqual({ kind: 'unknown' });
  });
});

const sentMaterial = (changes: object = {}) =>
  newMaterialInput.parse({
    name: ' Arena de río ',
    kind: 'aggregate',
    quantity_unit: 'kg',
    density_kg_per_m3: '1550.5',
    ...changes,
  });
const storedMaterial = (changes: Partial<Material> = {}): Material => ({
  id: SAND,
  name: 'Arena de río',
  kind: 'aggregate',
  quantityUnit: 'kg',
  densityKgPerM3: '1550.500',
  ...changes,
});

describe('a material saved with no answer (S8)', () => {
  test('the same material is saved, with its density as an exact decimal', () => {
    const row = storedMaterial();
    expect(
      unansweredMaterialSave(sentMaterial(), [
        storedMaterial({ id: CEMENT, name: 'Arena' }),
        row,
      ]),
    ).toEqual({ kind: 'saved', row });
  });

  test('no density on both sides is the same', () => {
    const row = storedMaterial({ densityKgPerM3: null });
    expect(
      unansweredMaterialSave(sentMaterial({ density_kg_per_m3: null }), [row]),
    ).toEqual({ kind: 'saved', row });
  });

  test.each<[string, Partial<Material>]>([
    ['the name in other case', { name: 'ARENA DE RÍO' }],
    ['another kind', { kind: 'other' }],
    ['another unit', { quantityUnit: 'l' }],
    ['another density', { densityKgPerM3: '1550.501' }],
    ['no density', { densityKgPerM3: null }],
  ])('the name with any other field is taken: %s', (_label, changes) => {
    expect(
      unansweredMaterialSave(sentMaterial(), [storedMaterial(changes)]),
    ).toEqual({ kind: 'taken' });
  });

  test('no material with that name is not saved, and no read is unknown', () => {
    expect(
      unansweredMaterialSave(sentMaterial(), [
        storedMaterial({ name: 'Arena de rio' }),
      ]),
    ).toEqual({ kind: 'notSaved' });
    expect(unansweredMaterialSave(sentMaterial(), null)).toEqual({
      kind: 'unknown',
    });
  });

  test('a name is the same without its case or its outer spaces', () => {
    expect(materialNameKey('  ARENA de Río ')).toBe(
      materialNameKey('Arena de río'),
    );
    expect(materialNameKey('Arena  de río')).not.toBe(
      materialNameKey('Arena de río'),
    );
  });
});

const mix = (archivedAt: string | null): MixDesign => ({
  id: CEMENT,
  name: 'Losa 250',
  strengthKgCm2: '250',
  slumpCm: '12',
  maxAggregateSizeMm: '19',
  archivedAt,
});

describe('an archive or a restore with no answer (odd/tasks/admin-mix-designs.md, S8)', () => {
  const active = mix(null);
  const archived = mix('2026-12-22T15:00:00+00:00');

  test('a mix design already in the wanted state is saved', () => {
    expect(unansweredArchive(true, archived)).toEqual({
      kind: 'saved',
      row: archived,
    });
    expect(unansweredArchive(false, active)).toEqual({
      kind: 'saved',
      row: active,
    });
  });

  test('one still in the other state is not saved', () => {
    expect(unansweredArchive(true, active)).toEqual({ kind: 'notSaved' });
    expect(unansweredArchive(false, archived)).toEqual({ kind: 'notSaved' });
  });

  test('a read that failed too leaves it unknown', () => {
    expect(unansweredArchive(true, null)).toEqual({ kind: 'unknown' });
  });
});

const sentMix = mixDesignInput.parse({
  name: ' Losa 250 ',
  strength_kg_cm2: '250',
  slump_cm: '12',
  max_aggregate_size_mm: '19',
  lines: [{ material_id: SAND, quantity_per_m3: '815.5', quantity_unit: 'kg' }],
});
const lineOf = (mixDesignId: string, quantityPerM3: string): MixDesignLine => ({
  id: `line-${mixDesignId}`,
  mixDesignId,
  materialId: SAND,
  quantityPerM3,
});
const OTHER = 'another';

describe('a mix design saved with no answer (odd/tasks/admin-mix-designs.md, S6)', () => {
  const stored = (changes: Partial<MixDesign> = {}, quantity = '815.500') => ({
    mixes: [
      { ...mix(null), id: OTHER, name: 'Losa' },
      { ...mix(null), ...changes },
    ],
    lines: [lineOf(OTHER, '1'), lineOf(CEMENT, quantity)],
  });

  test.each([
    ['a new one', null],
    ['an edit', CEMENT],
  ])('%s stored as it was sent is saved, with its own lines', (_label, id) => {
    expect(unansweredMixDesignSave(sentMix, id, stored())).toEqual({
      kind: 'saved',
      row: { mix: mix(null), lines: [lineOf(CEMENT, '815.500')] },
    });
  });

  test.each<[string, ReturnType<typeof stored>]>([
    ['a quantity', stored({}, '815.501')],
    ["another f'c", stored({ strengthKgCm2: '300' })],
    ['the name in other case', stored({ name: 'LOSA 250' })],
    ['archived', stored({ archivedAt: '2026-12-22T15:00:00+00:00' })],
  ])('a name with other content belongs to another one: %s', (_label, rows) => {
    expect(unansweredMixDesignSave(sentMix, null, rows)).toEqual({
      kind: 'taken',
    });
  });

  test('an edit that is still something else is not saved', () => {
    expect(unansweredMixDesignSave(sentMix, CEMENT, stored({}, '1'))).toEqual({
      kind: 'notSaved',
    });
  });

  test('an edit of an archived one is saved, for it stays archived', () => {
    const archivedAt = '2026-12-22T15:00:00+00:00';
    expect(
      unansweredMixDesignSave(sentMix, CEMENT, stored({ archivedAt })),
    ).toMatchObject({ kind: 'saved', row: { mix: { archivedAt } } });
  });

  test('no mix design with that name is not saved, and no read is unknown', () => {
    expect(
      unansweredMixDesignSave(sentMix, null, stored({ name: 'Losa 251' })),
    ).toEqual({ kind: 'notSaved' });
    expect(unansweredMixDesignSave(sentMix, null, null)).toEqual({
      kind: 'unknown',
    });
  });
});
