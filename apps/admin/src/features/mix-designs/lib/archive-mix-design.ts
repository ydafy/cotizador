import type { AppSupabaseClient } from '@cotizador/auth/types';
import type {
  MixDesignErrorKey,
  MixDesignFailureReport,
} from '@cotizador/costs/mix-design-error';
import type { MixDesign } from '@cotizador/costs/mix-design-rows';
import {
  loadMixDesign,
  setMixDesignArchived,
} from '@cotizador/costs/mix-designs-api';
import { unansweredArchive } from '@cotizador/costs/unanswered-save';

import { mayHaveSaved } from '@/shared/materials/save-materials';

/** `unconfirmed`: neither the update nor the read after it had an answer. */
export type ArchiveError = MixDesignErrorKey | 'unconfirmed';

export type ArchiveResult =
  { ok: true; mix: MixDesign } | { ok: false; error: ArchiveError };

/**
 * Archives a mix design or restores it (S8). When the update ends with no
 * answer, or with one that does not say whether it was made, the mix design is
 * read again before anything is told: the update may have reached the server.
 */
export const archiveMixDesign = async (
  {
    client,
    companyId,
    report,
  }: {
    client: AppSupabaseClient;
    companyId: string;
    report: (report: MixDesignFailureReport | undefined) => void;
  },
  mixDesignId: string,
  archived: boolean,
): Promise<ArchiveResult> => {
  const updated = await setMixDesignArchived(
    client,
    companyId,
    mixDesignId,
    archived,
  );
  if (updated.ok) {
    return updated;
  }
  report(updated.report);
  if (!mayHaveSaved(updated.error)) {
    return { ok: false, error: updated.error };
  }
  const read = await loadMixDesign(client, companyId, mixDesignId);
  if (!read.ok) {
    report(read.report);
  }
  const found = unansweredArchive(archived, read.ok ? read.mix : null);
  if (found.kind === 'saved') {
    return { ok: true, mix: found.row };
  }
  return {
    ok: false,
    error: found.kind === 'unknown' ? 'unconfirmed' : updated.error,
  };
};
