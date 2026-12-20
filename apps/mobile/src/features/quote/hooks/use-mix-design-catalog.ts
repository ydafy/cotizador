import { useCallback, useEffect, useRef, useState } from 'react';

import type { MixDesignCatalog } from '../lib/mix-design-catalog';
import {
  createMixDesignCatalogLoader,
  type MixDesignCatalogState,
} from '../lib/mix-design-catalog-loader';

/**
 * The mix designs the quote can use, read once from the catalog it is given,
 * and again on `retry` after a failure. The loader shows only the newest
 * read's answer and none after the screen closed. Pass a stable catalog: a
 * new one reads again.
 */
export function useMixDesignCatalog(catalog: MixDesignCatalog) {
  const [state, setState] = useState<MixDesignCatalogState>({
    status: 'loading',
  });
  const loader = useRef<ReturnType<typeof createMixDesignCatalogLoader> | null>(
    null,
  );

  useEffect(() => {
    const current = createMixDesignCatalogLoader(catalog, setState);
    loader.current = current;
    current.read();
    return () => {
      current.dispose();
    };
  }, [catalog]);

  const retry = useCallback(() => {
    loader.current?.retry();
  }, []);

  return { state, retry };
}
