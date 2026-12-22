import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';
import type {
  MixDesign,
  MixDesignLine,
  MixMaterial,
  MixMaterialPrice,
} from '@cotizador/costs/mix-design-rows';
import { loadMixDesigns } from '@cotizador/costs/mix-designs-api';
import type { MixDesignInput } from '@cotizador/costs/mix-design-form';
import type { MixDesignVersion } from '@cotizador/costs/mix-design-version';
import { useCallback, useMemo, useRef, useState } from 'react';

import { mayHaveSaved } from '@/shared/materials/save-materials';
import { useMaterialSaves } from '@/shared/materials/use-material-saves';
import { reportMixDesignsFailure } from '@/shared/mix-designs/report-mix-designs-failure';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { useLiveRead, type LiveRead } from '@/shared/use-live-read';

import { archiveMixDesign } from '../lib/archive-mix-design';
import {
  saveMix,
  type MixSaveResult,
  type MixSaveTarget,
} from '../lib/save-mix-design';
import {
  withSavedMixDesigns,
  type SavedMixDesigns,
} from '../logic/saved-mix-designs';

export type MixDesignsRead = LiveRead<
  {
    mixes: MixDesign[];
    lines: MixDesignLine[];
    materials: MixMaterial[];
    prices: MixMaterialPrice[];
  },
  MixDesignErrorKey
>;

interface MixOrVersion {
  mix: MixDesign;
  lines?: MixDesignVersion['lines'];
}

/**
 * The company's mix designs with their lines, read again when the tab is
 * shown, for the list, the detail and the editor; and what the owner does
 * there. Its result shows at once and stays while everything is read again.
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
  const [changed, setChanged] = useState<{
    since: typeof data;
    mixes: SavedMixDesigns;
  }>({ since: data, mixes: new Map() });
  if (changed.since !== data) {
    setChanged({ since: data, mixes: new Map() });
  }
  const remember = ({ mix, lines }: MixOrVersion) => {
    setChanged(({ since, mixes }) => ({
      since,
      mixes: new Map(mixes).set(mix.id, {
        mix,
        // An archive keeps the lines of a save before it.
        lines: lines ?? mixes.get(mix.id)?.lines,
      }),
    }));
  };
  // Nobody knows whether the last save of a mix design arrived.
  const unsure = useRef(false);

  const shown = useMemo(
    () =>
      data && {
        ...data,
        value: {
          ...withSavedMixDesigns(data.value, changed.mixes),
          prices: [...data.value.prices, ...saved.prices],
        },
      },
    [data, changed, saved],
  );

  return {
    read: { ...live, data: shown },
    savePrice,
    refreshIfUnsure,
    save: async (
      target: MixSaveTarget,
      input: MixDesignInput,
    ): Promise<MixSaveResult> => {
      const result = await saveMix(
        { client, companyId, report: reportMixDesignsFailure },
        target,
        input,
      );
      unsure.current = !result.ok && mayHaveSaved(result.error);
      if (result.ok) {
        remember(result.row);
      }
      // A refusal is often about something this page does not have yet, such as
      // the new unit of a material. A question has the version it asks about.
      if (!unsure.current && (result.ok || result.error !== 'changed')) {
        retry();
      }
      return result;
    },
    /** Shows the version that somebody else saved, in place of the one of the last read. */
    showStored: (stored: MixDesignVersion) => {
      remember(stored);
      retry();
    },
    /** Reads again, out of the editor, when its last save may have arrived. */
    refreshIfSaveUnsure: useCallback(() => {
      if (unsure.current) {
        unsure.current = false;
        retry();
      }
    }, [retry]),
    archive: async (mixDesignId: string, archived: boolean) => {
      const result = await archiveMixDesign(
        { client, companyId, report: reportMixDesignsFailure },
        mixDesignId,
        archived,
      );
      if (result.ok) {
        remember({ mix: result.mix });
      }
      // A refusal is often about something this page does not have yet.
      retry();
      return result;
    },
  };
}
