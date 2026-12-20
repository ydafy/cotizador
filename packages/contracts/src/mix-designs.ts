// Input for a mix design and its lines (odd/tasks/costs-mix-designs.md, S5).
// Field names are the column names of the mix design tables.
import { z } from 'zod';

import {
  QUANTITY_MAX_SCALE,
  entityName,
  materialId,
  quantityUnit,
} from './materials';
import { exactDecimal } from './primitives';

/** f'c in kg/cm², a whole number such as "250". */
export const strengthKgCm2 = exactDecimal({
  maxScale: 0,
}).brand<'StrengthKgCm2'>();
export type StrengthKgCm2 = z.infer<typeof strengthKgCm2>;

/** Slump in cm, with up to one decimal such as "12.5". */
export const slumpCm = exactDecimal({ maxScale: 1 }).brand<'SlumpCm'>();
export type SlumpCm = z.infer<typeof slumpCm>;

/** Maximum aggregate size in mm, with up to one decimal such as "9.5". */
export const maxAggregateSizeMm = exactDecimal({
  maxScale: 1,
}).brand<'MaxAggregateSizeMm'>();
export type MaxAggregateSizeMm = z.infer<typeof maxAggregateSizeMm>;

/** A quantity per m³ of concrete, in the unit of its material (kg or l). */
export const quantityPerM3 = exactDecimal({
  maxScale: QUANTITY_MAX_SCALE,
}).brand<'QuantityPerM3'>();
export type QuantityPerM3 = z.infer<typeof quantityPerM3>;

/**
 * A line carries the unit its quantity was entered in. public.save_mix_design() refuses
 * it with mix_design_line_unit_mismatch when the material's unit changed since.
 */
export const mixDesignLineInput = z.object({
  material_id: materialId,
  quantity_per_m3: quantityPerM3,
  quantity_unit: quantityUnit,
});
export type MixDesignLineInput = z.infer<typeof mixDesignLineInput>;

/**
 * The most lines a mix design holds. A real recipe has under a dozen; the cap bounds
 * what one save sends. public.save_mix_design() refuses more with the same message.
 */
export const MIX_DESIGN_MAX_LINES = 50;

/** A mix design header and its lines, at most one line per material. */
export const mixDesignInput = z.object({
  name: entityName,
  strength_kg_cm2: strengthKgCm2,
  slump_cm: slumpCm,
  max_aggregate_size_mm: maxAggregateSizeMm,
  lines: z
    .array(mixDesignLineInput, { error: 'mix_design_lines_invalid' })
    .min(1, { error: 'mix_design_lines_empty' })
    .max(MIX_DESIGN_MAX_LINES, { error: 'mix_design_lines_too_many' })
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, index) => {
        // A UUID may arrive in either case; both spell the same material.
        const key = line.material_id.toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            message: 'mix_design_duplicate_material',
            path: [index, 'material_id'],
          });
        }
        seen.add(key);
      });
    }),
});
export type MixDesignInput = z.infer<typeof mixDesignInput>;
