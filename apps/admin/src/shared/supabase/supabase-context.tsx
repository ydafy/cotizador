import { createContext, useContext, type ReactNode } from 'react';

import type { AppSupabaseClient } from '@cotizador/auth/types';

const SupabaseContext = createContext<AppSupabaseClient | null>(null);

/** Provides the panel's one Supabase client (create-admin-client.ts). */
export function SupabaseProvider({
  client,
  children,
}: {
  client: AppSupabaseClient;
  children: ReactNode;
}) {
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
