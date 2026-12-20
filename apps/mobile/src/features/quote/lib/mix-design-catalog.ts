import type { MixDesign } from '../logic/mix-design';

/**
 * Where the quote reads the company's mix designs (S1.4). The screen depends
 * on this port only; the route passes the Supabase one
 * (`supabase-mix-design-catalog.ts`), and tests pass their own.
 */
export interface MixDesignCatalog {
  /**
   * The active (not archived) mix designs of the member's company, in the
   * order the picker lists them. Rejects when they cannot be read.
   */
  listMixDesigns: () => Promise<MixDesign[]>;
}
