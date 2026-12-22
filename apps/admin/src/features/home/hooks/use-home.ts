import { loadMaterials } from '@cotizador/costs/materials-api';
import { useCallback } from 'react';

import { reportMaterialsFailure } from '@/shared/materials/report-materials-failure';
import { reportMixDesignsFailure } from '@/shared/mix-designs/report-mix-designs-failure';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead } from '@/shared/use-live-read';

import type { HomeReads } from '../components/home-view';
import { loadActiveMixDesigns } from '../lib/load-active-mix-designs';

/**
 * What Inicio shows, read when it opens and again when the tab is shown
 * (S10). The two reads are apart, so one that fails hides nothing of the
 * other.
 */
export function useHome(companyId: string): HomeReads {
  const client = useSupabase();
  const readMaterials = useCallback(
    () => loadMaterials(client, companyId),
    [client, companyId],
  );
  const readMixDesigns = useCallback(
    () => loadActiveMixDesigns(client, companyId),
    [client, companyId],
  );
  return {
    materials: useLiveRead(readMaterials, reportMaterialsFailure),
    mixDesigns: useLiveRead(readMixDesigns, reportMixDesignsFailure),
  };
}
