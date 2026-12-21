import { redirect } from '@tanstack/react-router';

import {
  appRouteRedirect,
  signInRouteRedirect,
  type OwnerGate,
} from '@/features/auth/logic/owner-gate';

import type { RouterAuth } from './router';

/**
 * The owner gate at the router's seam (odd/tasks/admin-auth.md, S5). The
 * routes read the gate when they load. The app sets it whenever the session
 * changes and, when it changed, invalidates the router, so the routes are
 * checked again. This is for the screens only: RLS protects the data.
 */
export function createGatedAuth(initial: OwnerGate): {
  auth: RouterAuth;
  /** Records the gate; returns whether it changed. */
  setGate: (gate: OwnerGate) => boolean;
} {
  let current = initial;
  return {
    auth: {
      beforeAppRoute: () => {
        const to = appRouteRedirect(current);
        if (to) {
          throw redirect({ to });
        }
      },
      beforeSignInRoute: () => {
        const to = signInRouteRedirect(current);
        if (to) {
          throw redirect({ to });
        }
      },
    },
    setGate: (gate) => {
      const changed = gate !== current;
      current = gate;
      return changed;
    },
  };
}
