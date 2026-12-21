import type { SessionState } from '@cotizador/auth/session-state';

/**
 * Who gets into the panel (odd/tasks/admin-auth.md, S1 and S5). The gate is
 * for the screens only: RLS decides what each user can read and change.
 * - `wait`: the stored session or the membership is still being read.
 * - `sign-in`: nobody is signed in.
 * - `owner`: an owner, who gets the panel.
 * - `seller`: a seller, sent to the app (design state 4).
 * - `no-access`: a signed-in user with no company (design state 5).
 * - `check-failed`: the membership could not be read, with Reintentar.
 */
export type OwnerGate =
  'wait' | 'sign-in' | 'owner' | 'seller' | 'no-access' | 'check-failed';

export const ownerGate = (state: SessionState): OwnerGate => {
  switch (state.status) {
    case 'loading':
    case 'checking':
      return 'wait';
    case 'signed-out':
      return 'sign-in';
    case 'member':
      return state.member.role === 'owner' ? 'owner' : 'seller';
    case 'no-membership':
      return 'no-access';
    case 'failed':
      return 'check-failed';
    default: {
      const unhandled: never = state;
      return unhandled;
    }
  }
};

/**
 * Where a route inside the panel sends a visitor, or null to let them in. A
 * session still being checked stays, and the panel shows that it is loading;
 * the router checks again once it settles.
 */
export const appRouteRedirect = (gate: OwnerGate): '/entrar' | null =>
  gate === 'owner' || gate === 'wait' ? null : '/entrar';

/** Where `/entrar` sends a visitor, or null to show sign-in or the gate screens. */
export const signInRouteRedirect = (gate: OwnerGate): '/' | null =>
  gate === 'owner' ? '/' : null;
