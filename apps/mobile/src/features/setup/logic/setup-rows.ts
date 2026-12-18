import { z } from 'zod';

import type {
  SetupMaterial,
  SetupMixDesign,
  SetupPrice,
} from './setup-progress';

/** The columns the setup reads, for `.select()`. No amount, no cost (S8). */
export const SETUP_MATERIAL_COLUMNS = 'id, name';
export const SETUP_PRICE_COLUMNS = 'material_id, valid_from';
export const SETUP_MIX_DESIGN_COLUMNS = 'id, archived_at';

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
  .object({ id: z.uuid(), archived_at: z.string().nullable() })
  .transform((row): SetupMixDesign => ({
    id: row.id,
    archivedAt: row.archived_at,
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
