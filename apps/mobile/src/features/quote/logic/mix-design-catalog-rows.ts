import { z } from 'zod';

import type { MixDesign } from './mix-design';

// Exact decimal text as Postgres prints a numeric: digits, then an optional
// fraction. Anything else, such as a JSON number, is refused (ADR 0004).
const exactDecimal = z.string().regex(/^\d+(\.\d+)?$/);

// One row of mix_design_catalog() (supabase/, #155), only the columns read.
const catalogRow = z.object({
  id: z.string().min(1),
  company_id: z.string().min(1),
  name: z.string(),
  strength_kg_cm2: exactDecimal,
  slump_cm: exactDecimal,
  max_aggregate_size_mm: exactDecimal,
});

/**
 * The mix designs of `companyId` in what mix_design_catalog() returned, in the
 * order the server sent them, with the numbers kept as exact text. The rpc
 * returns the designs of every company where the caller is an active member;
 * the quote shows only the company of the session. Null when the answer is
 * not a list of catalog rows.
 */
export const mixDesignsFromCatalogRows = (
  data: unknown,
  companyId: string,
): MixDesign[] | null => {
  const rows = z.array(catalogRow).safeParse(data);
  if (!rows.success) {
    return null;
  }
  return rows.data
    .filter((row) => row.company_id === companyId)
    .map((row) => ({
      id: row.id,
      name: row.name,
      strengthKgCm2: row.strength_kg_cm2,
      slumpCm: row.slump_cm,
      maxAggregateSizeMm: row.max_aggregate_size_mm,
    }));
};
