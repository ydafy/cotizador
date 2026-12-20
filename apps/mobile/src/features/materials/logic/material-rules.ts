import type { CompanyRole } from '@/shared/supabase/types';

/** Who reaches the materials and their prices: owners only (S2, L4). */
export const canManageMaterials = (role: CompanyRole): boolean =>
  role === 'owner';
