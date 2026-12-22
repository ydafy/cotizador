import type { MixDesignInput } from '@cotizador/contracts/mix-designs';
import { useCallback } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { useFocusedRead } from '@/shared/use-focused-read';

import {
  loadMixDesign,
  loadMixDesigns,
  loadMixMaterials,
  saveMixDesign,
  setMixDesignArchived,
  type MixDesignFailure,
} from '@cotizador/costs/mix-designs-api';
import { reportMixDesignsFailure } from '../lib/report-mix-designs-failure';

/** The company's mix designs, their lines and materials, read on focus. */
export function useMixDesigns(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMixDesigns(client, companyId),
    [client, companyId],
  );
  return useFocusedRead(read, reportMixDesignsFailure);
}

/** One mix design, its lines and every material of the company, read on focus. */
export function useMixDesign(companyId: string, mixDesignId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMixDesign(client, companyId, mixDesignId),
    [client, companyId, mixDesignId],
  );
  return useFocusedRead(read, reportMixDesignsFailure);
}

/** The materials a new mix design picks from, read on focus. */
export function useMixMaterials(companyId: string) {
  const client = useSupabase();
  const read = useCallback(
    () => loadMixMaterials(client, companyId),
    [client, companyId],
  );
  return useFocusedRead(read, reportMixDesignsFailure);
}

const reported = <T extends { ok: true } | MixDesignFailure>(result: T): T => {
  if (!result.ok) {
    reportMixDesignsFailure(result.report);
  }
  return result;
};

/**
 * Saving, archiving and restoring the owner's mix designs. An unexpected
 * failure is reported; the caller shows the message.
 */
export function useMixDesignActions(companyId: string) {
  const client = useSupabase();
  return {
    /** Creates with a null id, edits otherwise. */
    save: async (mixDesignId: string | null, input: MixDesignInput) =>
      reported(await saveMixDesign(client, companyId, mixDesignId, input)),
    setArchived: async (mixDesignId: string, archived: boolean) =>
      reported(
        await setMixDesignArchived(client, companyId, mixDesignId, archived),
      ),
  };
}
