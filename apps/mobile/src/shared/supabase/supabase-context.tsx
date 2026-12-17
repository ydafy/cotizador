import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useEnv } from '../env-context';

import { createSupabaseClient } from './client';
import type { AppSupabaseClient } from './types';

const SupabaseContext = createContext<AppSupabaseClient | null>(null);

/**
 * Creates the client once and refreshes the session only while the app is in
 * the foreground, as Supabase's Expo guide shows. Render it inside EnvProvider.
 */
export function SupabaseProvider({ children }: { children: ReactNode }) {
  const env = useEnv();
  const [client] = useState(() => createSupabaseClient(env));

  useEffect(() => {
    const refreshWhile = (active: boolean) => {
      if (active) {
        void client.auth.startAutoRefresh();
      } else {
        void client.auth.stopAutoRefresh();
      }
    };
    refreshWhile(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => {
      refreshWhile(state === 'active');
    });
    return () => {
      subscription.remove();
    };
  }, [client]);

  return (
    <SupabaseContext.Provider value={client}>
      {children}
    </SupabaseContext.Provider>
  );
}

export function useSupabase(): AppSupabaseClient {
  const client = useContext(SupabaseContext);
  if (!client) {
    throw new Error('useSupabase must be used inside SupabaseProvider');
  }
  return client;
}
