import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { useSupabase } from '@/shared/supabase/supabase-context';

import { resolveMember, signOut } from '@cotizador/auth/auth-api';
import { reportAuthFailure } from '../lib/report-auth-failure';
import {
  initialSession,
  sessionReducer,
  sessionState,
  type Member,
  type SessionState,
} from '@cotizador/auth/session-state';

interface SessionValue {
  state: SessionState;
  signOut: () => void;
  /** Resolves the membership again after a failure. */
  retry: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Follows the Auth session and resolves the signed-in user's membership with
 * claim_invitation() on every sign-in and app start, so a removed seller loses
 * access on the next start (S4). Render it inside SupabaseProvider.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const client = useSupabase();
  const [model, dispatch] = useReducer(sessionReducer, initialSession);
  const { userId, generation, attempt } = model;

  useEffect(() => {
    // Supabase calls inside this callback can deadlock the client, so it only
    // records the user; the effect below makes the calls.
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      dispatch({ type: 'session', userId: session?.user.id ?? null });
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
  // reported SIGNED_OUT, such as after a partial storage cleanup. One that
  // failed tells the user that the session is still open on this device.
  const handleSignOut = useCallback(() => {
    void signOut(client).then((result) => {
      if (result.ok) {
        dispatch({ type: 'session', userId: null });
        return;
      }
      reportAuthFailure(result.report);
      Alert.alert(
        t('auth.signOutFailed.title'),
        t('auth.signOutFailed.message'),
      );
    });
  }, [client, t]);
  const retry = useCallback(() => {
    dispatch({ type: 'retry' });
  }, []);

  const value = useMemo(
    () => ({ state: sessionState(model), signOut: handleSignOut, retry }),
    [model, handleSignOut, retry],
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

/** The signed-in member and sign-out, or null when the user is not a member. */
export function useMember(): { member: Member; signOut: () => void } | null {
  const { state, signOut: handleSignOut } = useSession();
  return state.status === 'member'
    ? { member: state.member, signOut: handleSignOut }
    : null;
}
