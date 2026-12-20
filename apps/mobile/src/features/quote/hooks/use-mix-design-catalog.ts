import { useCallback, useEffect, useRef, useState } from 'react';

import type { MixDesignCatalog } from '../lib/mix-design-catalog';
import type { MixDesign } from '../logic/mix-design';

export type MixDesignCatalogState =
  | { status: 'loading' }
  | { status: 'ready'; designs: MixDesign[] }
  | { status: 'failed' };

/**
 * The mix designs the quote can use, read once from the catalog it is given,
 * and again on `retry` after a failure.
 */
export function useMixDesignCatalog(catalog: MixDesignCatalog) {
  const [state, setState] = useState<MixDesignCatalogState>({
    status: 'loading',
  });
  // Each read gets a number; only the newest one's answer is shown, and none
  // after the screen closed.
  const latestRead = useRef(0);

  const read = useCallback(() => {
    latestRead.current += 1;
    const current = latestRead.current;
    catalog.listMixDesigns().then(
      (designs) => {
        if (current === latestRead.current) {
          setState({ status: 'ready', designs });
        }
      },
      () => {
        if (current === latestRead.current) {
          setState({ status: 'failed' });
        }
      },
    );
  }, [catalog]);

  useEffect(() => {
    read();
    return () => {
      latestRead.current += 1;
    };
  }, [read]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    read();
  }, [read]);

  return { state, retry };
}
