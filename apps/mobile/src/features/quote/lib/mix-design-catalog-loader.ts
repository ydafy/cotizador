import type { MixDesign } from '../logic/mix-design';

import type { MixDesignCatalog } from './mix-design-catalog';

export type MixDesignCatalogState =
  | { status: 'loading' }
  | { status: 'ready'; designs: MixDesign[] }
  | { status: 'failed' };

/**
 * Reads the catalog and reports each answer to `onChange`, without React, so
 * the guard is testable. Each read gets a number; only the newest read's
 * answer is reported, and none after `dispose` (the screen closed).
 */
export const createMixDesignCatalogLoader = (
  catalog: MixDesignCatalog,
  onChange: (state: MixDesignCatalogState) => void,
) => {
  let latest = 0;
  let disposed = false;

  const read = () => {
    if (disposed) {
      return;
    }
    latest += 1;
    const current = latest;
    const report = (state: MixDesignCatalogState) => {
      if (!disposed && current === latest) {
        onChange(state);
      }
    };
    catalog.listMixDesigns().then(
      (designs) => {
        report({ status: 'ready', designs });
      },
      () => {
        report({ status: 'failed' });
      },
    );
  };

  return {
    /** Reads the catalog; an older read still in flight is ignored. */
    read,
    /** Shows loading again and reads the catalog. */
    retry: () => {
      if (disposed) {
        return;
      }
      onChange({ status: 'loading' });
      read();
    },
    /** Ignores every answer from now on. */
    dispose: () => {
      disposed = true;
    },
  };
};
