import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from 'react';

import { resolveMember, signOut } from '@cotizador/auth/auth-api';
import {
  initialSession,
  sessionReducer,
  sessionState,
  type Member,
  type SessionState,
} from '@cotizador/auth/session-state';

import { useSupabase } from '@/shared/supabase/supabase-context';

import { reportAuthFailure } from '../lib/report-auth-failure';
import { failedForAfter, showsSignOutFailed } from '../logic/sign-out-notice';

export interface SessionValue {
  state: SessionState;
  signOut: () => void;
  /** Resolves the membership again after a failure. */
  retry: () => void;
  /** The last sign-out failed and the session is still open in this browser. */
  signOutFailed: boolean;
}

/** Exported for tests that render a screen with a fixed session. */
export const SessionContext = createContext<SessionValue | null>(null);

/**
 * Follows the Auth session and resolves the signed-in user's membership with
 * claim_invitation() on every sign-in and page load, so a removed owner loses
 * the panel on the next load. The web version of the mobile app's provider
 * (apps/mobile/src/features/auth/hooks/session-provider.tsx). Render it inside
 * SupabaseProvider.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useSupabase();
  const [model, dispatch] = useReducer(sessionReducer, initialSession);
  // The user whose last sign-out failed, so the notice never follows another user.
  const [signOutFailedFor, setSignOutFailedFor] = useState<string | null>(null);
  const { userId, generation, attempt } = model;
  const signOutFailed = showsSignOutFailed(signOutFailedFor, userId ?? null);

  useEffect(() => {
    // Supabase calls inside this callback can deadlock the client, so it only
    // records the user; the effect below makes the calls.
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      const sessionUserId = session?.user.id ?? null;
      dispatch({ type: 'session', userId: sessionUserId });
      setSignOutFailedFor((failedFor) =>
        failedForAfter(failedFor, sessionUserId),
      );
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    let active = true;
    if (userId) {
      void resolveMember(client).then((result) => {
        if (result.kind === 'failed') {
          reportAuthFailure(result.report);
        }
        if (active) {
          dispatch({ type: 'resolved', generation, attempt, result });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [client, userId, generation, attempt]);

  // A sign-out that worked leaves for the sign-in screen even when Auth never
  // reported SIGNED_OUT. One that failed tells the user that the session is
  // still open in this browser.
  const handleSignOut = useCallback(() => {
    setSignOutFailedFor(null);
    void signOut(client).then((result) => {
      if (result.ok) {
        dispatch({ type: 'session', userId: null });
        return;
      }
      reportAuthFailure(result.report);
      setSignOutFailedFor(userId ?? null);
    });
  }, [client, userId]);
  const retry = useCallback(() => {
    dispatch({ type: 'retry' });
  }, []);

  const value = useMemo(
    () => ({
      state: sessionState(model),
      signOut: handleSignOut,
      retry,
      signOutFailed,
    }),
    [model, handleSignOut, retry, signOutFailed],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}

/** The signed-in member, or null when the user is not a member. */
export function useMember(): Member | null {
  const { state } = useSession();
  return state.status === 'member' ? state.member : null;
}
