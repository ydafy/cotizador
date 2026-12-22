import { mayHaveSaved } from '@/shared/materials/save-materials';

import type { ArchiveError } from '../lib/archive-mix-design';

/** What the detail says about the last thing done on it. */
export type MixDesignNews =
  | { kind: 'archived' }
  | { kind: 'restored' }
  /** A new one, a copy or an edit. */
  | { kind: 'saved' }
  | { kind: 'priceSaved'; material: string }
  | { kind: 'failed'; error: ArchiveError };

/** How the last archive (`archive`) or restore ended; no error is saved. */
export interface ArchiveOutcome {
  archive: boolean;
  error: ArchiveError | null;
}

/**
 * What to say of it now that the page shows the mix design archived or not.
 * A request with no answer can arrive after its failure was told, and then
 * the page says what happened. A refusal cannot.
 */
export const archiveNews = (
  { archive, error }: ArchiveOutcome,
  isArchived: boolean,
): MixDesignNews | null => {
  if (isArchived === archive) {
    return error === null || mayHaveSaved(error)
      ? { kind: archive ? 'archived' : 'restored' }
      : null;
  }
  return error === null ? null : { kind: 'failed', error };
};
