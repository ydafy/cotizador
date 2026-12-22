import type { AppSupabaseClient } from './types';

export type RefreshingAuth = Pick<
  AppSupabaseClient['auth'],
  'initialize' | 'startAutoRefresh' | 'stopAutoRefresh'
>;

/** The part of React Native's AppState this needs, so Bun tests can fake it. */
export interface AppStateSource {
  currentState: string | null | undefined;
  addEventListener: (
    type: 'change',
    listener: (state: string) => void,
  ) => { remove: () => void };
}

/**
 * Refreshes the session only while the app is in the foreground, as Supabase's
 * Expo guide shows, until the returned function runs.
 */
export const refreshInForeground = (
  auth: RefreshingAuth,
  appState: AppStateSource,
): (() => void) => {
  let stopped = false;
  const apply = () => {
    void (!stopped && appState.currentState === 'active'
      ? auth.startAutoRefresh()
      : auth.stopAutoRefresh());
  };
  apply();
  // auth-js starts refreshing by itself when it finishes initializing, even for
  // a client made in the background or already replaced.
  void auth.initialize().then(apply);
  const subscription = appState.addEventListener('change', apply);
  return () => {
    stopped = true;
    subscription.remove();
    apply();
  };
};
