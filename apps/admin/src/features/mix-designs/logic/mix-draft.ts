/** The rules of the recipe while the owner edits it, apart from the form that shows them. */
import { MATERIAL_KINDS } from '@cotizador/costs/material-form';
import {
  availableMaterials,
  mixDesignLines,
  type MixDesignLine,
  type MixMaterial,
} from '@cotizador/costs/mix-design-rows';

export interface PickableGroup {
  kind: MixMaterial['kind'];
  materials: MixMaterial[];
}

/** The materials that the recipe does not have yet, by kind and then by name. */
export const pickableByKind = (
  materials: readonly MixMaterial[],
  chosenIds: readonly string[],
): PickableGroup[] => {
  const available = availableMaterials(materials, chosenIds);
  return MATERIAL_KINDS.map((kind) => ({
    kind,
    materials: available.filter((material) => material.kind === kind),
  })).filter((group) => group.materials.length > 0);
};

/**
 * The lines a form opens with, in the order of the detail. A line whose
 * material the read does not have goes last and is never left out: a save
 * deletes the lines it does not name.
 */
export const draftLines = (
  lines: readonly MixDesignLine[],
  materials: readonly MixMaterial[],
): MixDesignLine[] => {
  // The order does not depend on the prices.
  const known = mixDesignLines(lines, materials, [], '').map(
    (item) => item.line,
  );
  return [...known, ...lines.filter((line) => !known.includes(line))];
};

/** The material whose line takes the focus when the one at `removed` goes away. */
export const lineAfterRemoval = (
  materialIds: readonly string[],
  removed: number,
): string | null =>
  materialIds[removed + 1] ?? materialIds[removed - 1] ?? null;

const HEADER_FIELDS = [
  'name',
  'strength',
  'slump',
  'maxAggregateSize',
] as const;

/**
 * The first field with an error, in the order of the page: one of the header,
 * a line by its place, or `lines` when the recipe has none.
 */
export const firstInvalid = (
  errors: Partial<Record<(typeof HEADER_FIELDS)[number] | 'lines', unknown>>,
):
  | { field: (typeof HEADER_FIELDS)[number] | 'lines' }
  | { line: number }
  | null => {
  const field = HEADER_FIELDS.find((name) => errors[name] !== undefined);
  if (field) {
    return { field };
  }
  if (errors.lines === undefined) {
    return null;
  }
  const line = Array.isArray(errors.lines)
    ? errors.lines.findIndex(Boolean)
    : -1;
  return line === -1 ? { field: 'lines' } : { line };
};
