import type { MixDesign } from '../logic/mix-design';

/**
 * Where the quote reads the company's mix designs (S1.4). The screen depends
 * on this port only. Until #17 merges, the route passes the sample catalog;
 * T4 passes one that reads the mix_designs table of #17.
 */
export interface MixDesignCatalog {
  /**
   * The active (not archived) mix designs of the member's company, in the
   * order the picker lists them. Rejects when they cannot be read.
   */
  listMixDesigns: () => Promise<MixDesign[]>;
}
