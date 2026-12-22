import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState } from 'react-native';

import {
  useReplaceSupabase,
  useSupabase,
} from '@/shared/supabase/supabase-context';

import { resolveMember, signOut } from '@cotizador/auth/auth-api';
import { newFailures, reportOnce } from '@cotizador/auth/failure-report';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { appReturn } from '../logic/app-return';
import { checkSchedule } from '../logic/auto-retry';
import { followSession } from '../logic/follow-session';
import { runningChecks } from '../logic/running-checks';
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

// Once per app start: an outage replaces the client again and again.
const reportAuthOutage = reportOnce(reportAuthFailure);

/**
 * Follows the Auth session and resolves the signed-in user's membership with
 * claim_invitation() on every sign-in and app start. It checks again, without
 * leaving the screen, when the user comes back to the app and on a token
 * refresh, so a removed seller loses access then, and by itself after a failure
 * (auto-retry.ts). A stored session that cannot reach Auth stays `loading`.
 * Render it inside SupabaseProvider.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const client = useSupabase();
  const replaceClient = useReplaceSupabase();
  const [model, dispatch] = useReducer(sessionReducer, initialSession);
  const { userId, generation, attempt, resolved } = model;
  const [checks] = useState(runningChecks);
  const [isNewFailure] = useState(newFailures);
  const [schedule] = useState(() =>
    checkSchedule(() => {
      dispatch({ type: 'recheck' });
    }),
  );
  const shown = useRef(resolved);
  useEffect(() => {
    shown.current = resolved;
  }, [resolved]);

  useEffect(
    () =>
      followSession(client.auth, {
        onSession: (sessionUserId) => {
          dispatch({ type: 'session', userId: sessionUserId });
        },
        onTokenRefreshed: () => {
          if (!checks.any()) {
            dispatch({ type: 'recheck' });
          }
        },
        onAuthOutage: reportAuthOutage,
        onUnreachable: replaceClient,
      }),
    [client, replaceClient, checks],
  );

  useEffect(() => {
    let wasInBackground = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', (state) => {
      const next = appReturn(wasInBackground, state);
      wasInBackground = next.wasInBackground;
      if (next.returned) {
        schedule.restart();
        dispatch({ type: 'recheck' });
      }
    });
    return () => {
      subscription.remove();
    };
  }, [schedule]);

  useEffect(() => {
    let active = true;
    if (userId) {
      void checks.track(resolveMember(client)).then((result) => {
        if (result.kind !== 'failed') {
          isNewFailure(null);
        } else if (
          result.report &&
          isNewFailure(JSON.stringify(result.report))
        ) {
          reportAuthFailure(result.report);
        }
        if (active) {
          schedule.answered(shown.current, result);
          dispatch({ type: 'resolved', generation, attempt, result });
        }
      });
    } else {
      schedule.restart();
    }
    return () => {
      active = false;
      schedule.cancel();
    };
  }, [client, checks, isNewFailure, schedule, userId, generation, attempt]);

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
    schedule.restart();
    dispatch({ type: 'retry' });
  }, [schedule]);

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
