import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useEnv } from '../env-context';

import { createSessionStorage, createSupabaseClient } from './client';
import { refreshInForeground } from './foreground-refresh';
import type { AppSupabaseClient } from './types';

interface SupabaseValue {
  client: AppSupabaseClient;
  replaceClient: () => void;
}

const SupabaseContext = createContext<SupabaseValue | null>(null);

/**
 * Owns the app's one client: refreshes its session only in the foreground, and
 * replaces it when the session provider asks. Render it inside EnvProvider.
 */
export function SupabaseProvider({ children }: { children: ReactNode }) {
  const env = useEnv();
  const [storage] = useState(createSessionStorage);
  const [client, setClient] = useState(() =>
    createSupabaseClient(env, storage),
  );

  useEffect(() => refreshInForeground(client.auth, AppState), [client]);

  const replaceClient = useCallback(() => {
    // Stops its refresh timers and drops its listeners.
    void client.auth.dispose();
    setClient(createSupabaseClient(env, storage));
  }, [client, env, storage]);
  const value = useMemo(
    () => ({ client, replaceClient }),
    [client, replaceClient],
  );

  return (
    <SupabaseContext.Provider value={value}>
      {children}
    </SupabaseContext.Provider>
  );
}

function useSupabaseValue(): SupabaseValue {
  const value = useContext(SupabaseContext);
  if (!value) {
    throw new Error('useSupabase must be used inside SupabaseProvider');
  }
  return value;
}

export function useSupabase(): AppSupabaseClient {
  return useSupabaseValue().client;
}

/**
 * Swaps the client for a new one over the same stored session. Only for the
 * session provider while it waits for the network (follow-session.ts).
 */
export function useReplaceSupabase(): () => void {
  return useSupabaseValue().replaceClient;
}
