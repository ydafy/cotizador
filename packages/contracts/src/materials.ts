// Inputs for a company's materials and their purchase prices (odd/tasks/costs-mix-designs.md,
// S3 and S4). Field names are the column names of the materials tables.
import { z } from 'zod';

import { exactDecimal, nonNegativeCents } from './primitives';

/** Decimals kept for a density, a bag size, or a quantity per m³. */
export const QUANTITY_MAX_SCALE = 3;

export const MATERIAL_KINDS = [
  'cement',
  'aggregate',
  'water',
  'admixture',
  'fiber',
  'other',
] as const;
export const materialKind = z.enum(MATERIAL_KINDS, {
  error: 'material_kind_invalid',
});
export type MaterialKind = z.infer<typeof materialKind>;

/** The unit a material's quantities take in a mix: kilograms or liters. */
export const QUANTITY_UNITS = ['kg', 'l'] as const;
export const quantityUnit = z.enum(QUANTITY_UNITS, {
  error: 'quantity_unit_invalid',
});
export type QuantityUnit = z.infer<typeof quantityUnit>;

/** The unit a material was bought in: kilogram, metric ton, cubic meter, liter, or bag. */
export const PURCHASE_UNITS = ['kg', 't', 'm3', 'l', 'bag'] as const;
export type PurchaseUnit = (typeof PURCHASE_UNITS)[number];

export const materialId = z
  .uuid({ error: 'material_id_invalid' })
  .brand<'MaterialId'>();
export type MaterialId = z.infer<typeof materialId>;

export const densityKgPerM3 = exactDecimal({
  maxScale: QUANTITY_MAX_SCALE,
}).brand<'DensityKgPerM3'>();
export type DensityKgPerM3 = z.infer<typeof densityKgPerM3>;

export const bagKg = exactDecimal({
  maxScale: QUANTITY_MAX_SCALE,
}).brand<'BagKg'>();
export type BagKg = z.infer<typeof bagKg>;

/** A non-blank name without surrounding spaces. */
export const entityName = z
  .string({ error: 'name_not_string' })
  .trim()
  .min(1, { error: 'name_blank' });

export const newMaterialInput = z.object({
  name: entityName,
  kind: materialKind,
  quantity_unit: quantityUnit,
  density_kg_per_m3: densityKgPerM3
    .nullish()
    .transform((density) => density ?? null),
});
export type NewMaterialInput = z.infer<typeof newMaterialInput>;

/**
 * The earliest day a new price can take effect. The maintainer chose it (#15,
 * question 28). A stored row is read whatever its date is.
 */
export const EARLIEST_PRICE_DATE = '2020-01-01';

const priceFields = {
  material_id: materialId,
  // What the plant pays before IVA: the owner enters material prices without it.
  price_before_iva_cents: nonNegativeCents,
  // A date with no time. It may be in the future: the current price is the
  // latest one that is not (S4).
  valid_from: z.iso
    // `abort`: a text that is no date is not also too early.
    .date({ error: 'valid_from_invalid', abort: true })
    // Two ISO dates compare as text.
    .refine((date) => date >= EARLIEST_PRICE_DATE, {
      error: 'valid_from_too_early',
    }),
};

/**
 * A new row of a material's price history. A bag carries its kg; every other
 * unit carries none, and the output sets `bag_kg` to null.
 */
export const newMaterialPriceInput = z.discriminatedUnion(
  'purchase_unit',
  [
    z.object({
      ...priceFields,
      purchase_unit: z.literal('bag'),
      bag_kg: bagKg,
    }),
    z.object({
      ...priceFields,
      purchase_unit: z.enum(['kg', 't', 'm3', 'l']),
      bag_kg: z
        .null({ error: 'bag_kg_only_for_bag' })
        .optional()
        .transform(() => null),
    }),
  ],
  { error: 'purchase_unit_invalid' },
);
export type NewMaterialPriceInput = z.infer<typeof newMaterialPriceInput>;
