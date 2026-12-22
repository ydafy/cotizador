/**
 * A mix design at one moment, to tell whether it changed somewhere else since
 * a form opened (odd/tasks/admin-mix-designs.md, S5) and whether a save with
 * no answer is stored (S6).
 */
import type { MixDesignInput } from '@cotizador/contracts/mix-designs';

import { sameDecimalText } from './amounts';
import type { MixDesign, MixDesignLine } from './mix-design-rows';

/** The header and its own lines, in any order. */
export interface MixDesignVersion {
  mix: MixDesign;
  lines: readonly MixDesignLine[];
}

/**
 * What a save of `input` leaves stored. A save never touches the archive
 * state. The database names the lines; until it is read, the material does.
 */
export const sentMixDesign = (
  { id, archivedAt }: Pick<MixDesign, 'id' | 'archivedAt'>,
  input: MixDesignInput,
): MixDesignVersion => ({
  mix: {
    id,
    archivedAt,
    name: input.name,
    strengthKgCm2: input.strength_kg_cm2,
    slumpCm: input.slump_cm,
    maxAggregateSizeMm: input.max_aggregate_size_mm,
  },
  lines: input.lines.map((line) => ({
    id: `${id} ${line.material_id}`,
    mixDesignId: id,
    materialId: line.material_id,
    quantityPerM3: line.quantity_per_m3,
  })),
});

/**
 * Whether two versions say the same: the name, f'c, slump, TMA, whether it is
 * archived, and the quantity of each material. Decimals compare by value, and
 * the order and the ids of the lines do not count.
 */
export const sameMixDesign = (
  a: MixDesignVersion,
  b: MixDesignVersion,
): boolean => {
  // One line per material (the database keeps it unique).
  const quantities = new Map(
    a.lines.map((line) => [line.materialId, line.quantityPerM3]),
  );
  return (
    a.mix.name === b.mix.name &&
    sameDecimalText(a.mix.strengthKgCm2, b.mix.strengthKgCm2) &&
    sameDecimalText(a.mix.slumpCm, b.mix.slumpCm) &&
    sameDecimalText(a.mix.maxAggregateSizeMm, b.mix.maxAggregateSizeMm) &&
    (a.mix.archivedAt === null) === (b.mix.archivedAt === null) &&
    a.lines.length === b.lines.length &&
    b.lines.every((line) => {
      const quantity = quantities.get(line.materialId);
      return (
        quantity !== undefined && sameDecimalText(quantity, line.quantityPerM3)
      );
    })
  );
};
