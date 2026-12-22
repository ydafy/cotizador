import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import type {
  MixDesign,
  MixDesignLine,
  MixMaterial,
  MixMaterialPrice,
} from '@cotizador/costs/mix-design-rows';
import { loadMixDesigns } from '@cotizador/costs/mix-designs-api';
import { useCallback, useMemo, useState } from 'react';

import { useMaterialSaves } from '@/shared/materials/use-material-saves';
import { reportMixDesignsFailure } from '@/shared/mix-designs/report-mix-designs-failure';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead, type LiveRead } from '@/shared/use-live-read';

import { archiveMixDesign } from '../lib/archive-mix-design';

export type MixDesignsRead = LiveRead<
  {
    mixes: MixDesign[];
    lines: MixDesignLine[];
    materials: MixMaterial[];
    prices: MixMaterialPrice[];
  },
  MixDesignErrorKey
>;

/**
 * The company's mix designs with their lines, read again when the tab is
 * shown, for the list and for the detail; and what the owner does there. Its
 * result shows at once and stays while everything is read again.
 */
export function useMixDesigns(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMixDesigns(client, companyId),
    [client, companyId],
  );
  const live = useLiveRead(read, reportMixDesignsFailure);
  const { data, retry } = live;
  const { saved, savePrice, refreshIfUnsure } = useMaterialSaves(
    companyId,
    retry,
  );

  // The mix designs changed since the last answer. The next one has them, and
  // whatever changed on the phone meanwhile.
  const [changed, setChanged] = useState({
    since: data,
    mixes: new Map<string, MixDesign>(),
  });
  if (changed.since !== data) {
    setChanged({ since: data, mixes: new Map() });
  }

  const shown = useMemo(
    () =>
      data && {
        ...data,
        value: {
          ...data.value,
          mixes: data.value.mixes.map(
            (mix) => changed.mixes.get(mix.id) ?? mix,
          ),
          prices: [...data.value.prices, ...saved.prices],
        },
      },
    [data, changed, saved],
  );

  return {
    read: { ...live, data: shown },
    savePrice,
    refreshIfUnsure,
    archive: async (mixDesignId: string, archived: boolean) => {
      const result = await archiveMixDesign(
        { client, companyId, report: reportMixDesignsFailure },
        mixDesignId,
        archived,
      );
      if (result.ok) {
        setChanged(({ since, mixes }) => ({
          since,
          mixes: new Map(mixes).set(result.mix.id, result.mix),
        }));
      }
      // A refusal is often about something this page does not have yet.
      retry();
      return result;
    },
  };
}
