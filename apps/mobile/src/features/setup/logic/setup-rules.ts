import type { CompanyRole } from '@/shared/supabase/types';

/**
 * Who reaches "Configura tu planta" and the home summary: owners only, as the
 * materials and mix designs they wrap (S2, L4).
 */
export const canSetUpPlant = (role: CompanyRole): boolean => role === 'owner';
