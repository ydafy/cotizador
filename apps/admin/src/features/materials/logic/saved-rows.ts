import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';

export interface MaterialRows {
  materials: Material[];
  prices: MaterialPrice[];
}

const missing = <Row extends { id: string }>(
  rows: readonly Row[],
  saved: readonly Row[],
): Row[] => {
  const ids = new Set(rows.map(({ id }) => id));
  return saved.filter(({ id }) => !ids.has(id));
};

/**
 * The rows of the last read and the ones this page saved. A read that started
 * before a save, or one that fails after it, never hides the saved row. No
 * row is ever deleted (ADR 0004), so a saved one stays true, and once the
 * read has it the read wins.
 */
export const withSavedRows = <Rows extends MaterialRows>(
  rows: Rows,
  saved: MaterialRows,
): Rows => ({
  ...rows,
  materials: [...rows.materials, ...missing(rows.materials, saved.materials)],
  prices: [...rows.prices, ...missing(rows.prices, saved.prices)],
});
