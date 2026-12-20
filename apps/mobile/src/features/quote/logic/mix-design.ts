/**
 * A mix design as the seller's quote reads it. The fields follow `MixDesign`
 * of #17 (`features/mix-designs/logic/mix-design-rows.ts` on
 * `feat/costs-mix-designs`, columns `strength_kg_cm2`, `slump_cm` and
 * `max_aggregate_size_mm`), so T4 swaps the catalog, not the screen. The
 * numbers are exact text, as Postgres gives them (ADR 0004).
 */
export interface MixDesign {
  id: string;
  name: string;
  /** f'c in kg/cm². */
  strengthKgCm2: string;
  /** Revenimiento in cm. */
  slumpCm: string;
  /** Tamaño máximo de agregado (TMA) in mm. */
  maxAggregateSizeMm: string;
}

/**
 * Exact decimal text as the picker shows it: trailing zeros of the fraction
 * dropped, and the point when no fraction is left ("12.50" is "12.5", "19.0"
 * is "19", "250" stays "250"). Display only: it never rounds or parses the
 * number, so every significant digit stays (ADR 0004).
 */
export const displayDecimal = (text: string): string =>
  text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;

// A phone keyboard may type a typographic apostrophe or an acute accent for the
// one in "f'c".
const APOSTROPHES = /[’‘´`]/g;
const COMBINING_MARKS = /\p{Mn}/gu;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(APOSTROPHES, "'")
    .toLowerCase()
    .trim();

/**
 * The designs whose name or f'c contains the search, ignoring case, accents
 * and surrounding spaces, in the catalog's order. A blank search keeps all.
 */
export const filterMixDesigns = (
  designs: readonly MixDesign[],
  query: string,
): MixDesign[] => {
  const wanted = normalize(query);
  if (wanted === '') {
    return [...designs];
  }
  return designs.filter(
    (design) =>
      normalize(design.name).includes(wanted) ||
      design.strengthKgCm2.includes(wanted),
  );
};
