import { loadMaterials } from '@cotizador/costs/materials-api';
import { useCallback, useMemo } from 'react';

import { reportMaterialsFailure } from '@/shared/materials/report-materials-failure';
import { withSavedRows } from '@/shared/materials/saved-rows';
import { useMaterialSaves } from '@/shared/materials/use-material-saves';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead } from '@/shared/use-live-read';

/**
 * The company's materials and all their prices, read again when the tab is
 * shown, and the saves of a new one. A saved row shows at once and stays
 * while the list is read again.
 */
export function useMaterials(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMaterials(client, companyId),
    [client, companyId],
  );
  const live = useLiveRead(read, reportMaterialsFailure);
  const { data, retry } = live;
  const { saved, ...saves } = useMaterialSaves(companyId, retry);
  const withSaved = useMemo(
    () => data && { ...data, value: withSavedRows(data.value, saved) },
    [data, saved],
  );
  return { read: { ...live, data: withSaved }, ...saves };
}
