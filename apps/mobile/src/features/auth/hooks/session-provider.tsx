import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';

import { resolveMember, signOut } from '../lib/auth-api';
import {
  sessionState,
  type Member,
  type ResolvedMember,
  type SessionState,
} from '../logic/session-state';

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
  const client = useSupabase();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [resolved, setResolved] = useState<ResolvedMember | null>(null);

  useEffect(() => {
    // Supabase calls inside this callback can deadlock the client, so it only
    // records the user; the effect below makes the calls.
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    let active = true;
    if (userId) {
      void resolveMember(client).then((result) => {
        if (active) {
          setResolved({ userId, attempt, result });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [client, userId, attempt]);

  const handleSignOut = useCallback(() => {
    void signOut(client);
  }, [client]);
  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  const value = useMemo(
    () => ({
      state: sessionState(userId, attempt, resolved),
      signOut: handleSignOut,
      retry,
    }),
    [userId, attempt, resolved, handleSignOut, retry],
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
