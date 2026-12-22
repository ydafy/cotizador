import { useRouter, type HistoryLocation } from '@tanstack/react-router';
import { useCallback, useRef } from 'react';

/**
 * Runs a close at most once per history entry. Going back takes a moment, and
 * a second Escape or click in it would leave the page.
 */
export function useCloseOnce() {
  const { history } = useRouter();
  const closedAt = useRef<HistoryLocation>(null);
  return useCallback(
    (close: () => void) => {
      if (closedAt.current !== history.location) {
        closedAt.current = history.location;
        close();
      }
    },
    [history],
  );
}
