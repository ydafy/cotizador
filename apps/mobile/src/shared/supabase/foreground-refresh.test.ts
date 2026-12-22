import { describe, expect, test } from 'bun:test';

import { refreshInForeground } from './foreground-refresh';

// auth-js starts its ticker by itself when it finishes initializing.
const fakeAuth = () => {
  const { promise, resolve } = Promise.withResolvers<{ error: null }>();
  const auth = {
    refreshing: false,
    initialize: () => promise,
    startAutoRefresh: async () => {
      auth.refreshing = true;
    },
    stopAutoRefresh: async () => {
      auth.refreshing = false;
    },
  };
  const initialized = async () => {
    auth.refreshing = true;
    resolve({ error: null });
    await promise;
    await Promise.resolve();
  };
  return { auth, initialized };
};

const fakeAppState = (currentState: string) => {
  const listeners = new Set<(state: string) => void>();
  const source = {
    currentState,
    addEventListener: (_type: 'change', listener: (state: string) => void) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
  const change = (state: string) => {
    source.currentState = state;
    for (const listener of listeners) {
      listener(state);
    }
  };
  return { source, change };
};

describe('refreshInForeground', () => {
  test('refreshes only while the app is active', async () => {
    const { auth, initialized } = fakeAuth();
    const { source, change } = fakeAppState('active');
    refreshInForeground(auth, source);
    await initialized();
    expect(auth.refreshing).toBe(true);
    change('background');
    expect(auth.refreshing).toBe(false);
    change('active');
    expect(auth.refreshing).toBe(true);
  });

  test('a client made in the background stays stopped once it initializes', async () => {
    const { auth, initialized } = fakeAuth();
    const { source } = fakeAppState('background');
    refreshInForeground(auth, source);
    await initialized();
    expect(auth.refreshing).toBe(false);
  });

  test('a replaced client stays stopped', async () => {
    const { auth, initialized } = fakeAuth();
    const { source, change } = fakeAppState('active');
    const stop = refreshInForeground(auth, source);
    stop();
    expect(auth.refreshing).toBe(false);
    await initialized();
    change('active');
    expect(auth.refreshing).toBe(false);
  });
});
