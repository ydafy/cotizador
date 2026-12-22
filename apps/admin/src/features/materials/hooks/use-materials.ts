import { loadMaterials } from '@cotizador/costs/materials-api';
import { useCallback } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead } from '@/shared/use-live-read';

import { reportMaterialsFailure } from '../lib/report-materials-failure';

/** The company's materials and all their prices, read again when the tab is shown. */
export function useMaterials(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMaterials(client, companyId),
    [client, companyId],
  );
  return useLiveRead(read, reportMaterialsFailure);
}
