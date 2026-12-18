import { z } from 'zod';

import type { CompanyRole } from '@/shared/supabase/types';

/** Who reaches the mix designs and their lines: owners only (S2, L4). */
export const canManageMixDesigns = (role: CompanyRole): boolean =>
  role === 'owner';

const uuid = z.uuid();

/** A route parameter as a mix design id, or null: a link may carry anything. */
export const parseMixDesignId = (value: unknown): string | null => {
  const parsed = uuid.safeParse(value);
  return parsed.success ? parsed.data : null;
};
