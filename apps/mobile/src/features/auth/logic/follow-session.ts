import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import type { AppSupabaseClient } from '@/shared/supabase/types';

export type SessionAuth = Pick<
  AppSupabaseClient['auth'],
  'getSession' | 'onAuthStateChange'
>;

// Each new client already retries for about 25 s, so the pause is short.
const RETRY_DELAY_MS = 3_000;

/**
 * Reports the session of one client until the returned function runs. Offline,
 * auth-js reports a stored session that it cannot refresh as an initial null,
 * the same as no session. getSession() tells them apart: a retryable error
 * means a session is waiting for the network, so `onUnreachable` asks for a new
 * client after a pause. This client would repeat its cached failure for 60 s.
 */
export const followSession = (
  auth: SessionAuth,
  {
    onSession,
    onTokenRefreshed,
    onUnreachable,
    retryDelayMs = RETRY_DELAY_MS,
  }: {
    onSession: (userId: string | null) => void;
    onTokenRefreshed: () => void;
    onUnreachable: () => void;
    retryDelayMs?: number;
  },
): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Grows with every event and on stop, so a late answer never applies.
  let latest = 0;
  const supersede = () => {
    clearTimeout(timer);
    latest += 1;
    return latest;
  };

  const checkInitialNull = async (current: number) => {
    const { userId, unreachable } = await auth.getSession().then(
      ({ data, error }) => ({
        userId: data.session?.user.id ?? null,
        unreachable: isAuthRetryableFetchError(error),
      }),
      () => ({ userId: null, unreachable: false }),
    );
    if (current !== latest) {
      return;
    }
    if (unreachable) {
      timer = setTimeout(onUnreachable, retryDelayMs);
    } else {
      onSession(userId);
    }
  };

  // Supabase calls inside this callback can deadlock the client, so it only
  // reports, and the check runs from a timer.
  const {
    data: { subscription },
  } = auth.onAuthStateChange((event, session) => {
    const current = supersede();
    if (event === 'INITIAL_SESSION' && !session) {
      timer = setTimeout(() => {
        void checkInitialNull(current);
      }, 0);
      return;
    }
    onSession(session?.user.id ?? null);
    if (event === 'TOKEN_REFRESHED') {
      onTokenRefreshed();
    }
  });
  return () => {
    subscription.unsubscribe();
    supersede();
  };
};
