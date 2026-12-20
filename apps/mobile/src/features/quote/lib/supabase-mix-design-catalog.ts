import type { AppSupabaseClient } from '@/shared/supabase/types';

import { mixDesignsFromCatalogRows } from '../logic/mix-design-catalog-rows';

import type { MixDesignCatalog } from './mix-design-catalog';

/**
 * The company's mix designs from mix_design_catalog() (#155): the active
 * designs of the companies where the caller is an active owner or seller,
 * ordered by name, then id. Keeps only `companyId`, the company of the
 * session. Rejects on an rpc error or an answer that is not catalog rows, so
 * the screen shows its load error with a retry.
 */
export const createSupabaseMixDesignCatalog = (
  client: AppSupabaseClient,
  companyId: string,
): MixDesignCatalog => ({
  listMixDesigns: async () => {
    const { data, error } = await client.rpc('mix_design_catalog');
    if (error) {
      throw new Error(`mix_design_catalog failed: ${error.message}`);
    }
    const designs = mixDesignsFromCatalogRows(data, companyId);
    if (!designs) {
      throw new Error('mix_design_catalog returned unexpected rows');
    }
    return designs;
  },
});
