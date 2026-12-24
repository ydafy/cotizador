import { useEffect, useRef } from 'react';

import { returnFocusId } from '@/shared/return-focus';

/**
 * Gives the focus back to the link of the page that opened what just closed.
 * The page reads again when the owner comes back, so the focus waits on the
 * heading until `ready`, and stays there when the link is gone. It moves once,
 * and never away from where the owner took it meanwhile.
 */
export function useReturnFocus(
  /** Undefined when the owner did not come back from a link of the page. */
  openerId: string | undefined,
  headingId: string,
  /** Whether the page shows its links, or why it cannot. */
  ready: boolean,
) {
  const pending = useRef(openerId);
  useEffect(() => {
    if (pending.current === undefined) {
      return;
    }
    const heading = document.getElementById(headingId);
    const focused = document.activeElement;
    if (!ready) {
      heading?.focus();
      return;
    }
    const target = returnFocusId(pending.current, headingId);
    pending.current = undefined;
    if (focused === heading || focused === document.body) {
      document.getElementById(target)?.focus();
    }
  }, [headingId, ready]);
}
