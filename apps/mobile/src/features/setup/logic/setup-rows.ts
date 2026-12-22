import { z } from 'zod';

import type {
  PendingLine,
  PendingMixDesign,
  SetupMaterial,
  SetupPrice,
} from './setup-progress';

/** The columns the setup reads, for `.select()`. No amount, no cost (S8). */
export const SETUP_MATERIAL_COLUMNS = 'id, name';
export const SETUP_PRICE_COLUMNS = 'material_id, valid_from';
export const SETUP_MIX_DESIGN_COLUMNS = 'id, name, archived_at';
/** Which material each mix design uses, for the pending items (S5); no quantity. */
export const SETUP_LINE_COLUMNS = 'mix_design_id, material_id';

const materialRow = z
  .object({ id: z.uuid(), name: z.string().min(1) })
  .transform((row): SetupMaterial => ({ id: row.id, name: row.name }));

const priceRow = z
  .object({ material_id: z.uuid(), valid_from: z.iso.date() })
  .transform((row): SetupPrice => ({
    materialId: row.material_id,
    validFrom: row.valid_from,
  }));

const mixDesignRow = z
  .object({
    id: z.uuid(),
    name: z.string().min(1),
    archived_at: z.string().nullable(),
  })
  .transform((row): PendingMixDesign => ({
    id: row.id,
    name: row.name,
    archivedAt: row.archived_at,
  }));

const lineRow = z
  .object({ mix_design_id: z.uuid(), material_id: z.uuid() })
  .transform((row): PendingLine => ({
    mixDesignId: row.mix_design_id,
    materialId: row.material_id,
  }));

const parseList =
  <T>(schema: z.ZodType<T>) =>
  (data: unknown): T[] | null => {
    const parsed = z.array(schema).safeParse(data);
    return parsed.success ? parsed.data : null;
  };

/** The rows of each select, or null when they are not what the app reads. */
export const parseSetupMaterialRows = parseList(materialRow);
export const parseSetupPriceRows = parseList(priceRow);
export const parseSetupMixDesignRows = parseList(mixDesignRow);
export const parseSetupLineRows = parseList(lineRow);
