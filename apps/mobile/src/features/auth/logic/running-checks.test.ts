import { describe, expect, test } from 'bun:test';

import { resolveMember } from '@cotizador/auth/auth-api';

import { createAppClient } from '@/shared/supabase/create-app-client';

import { followSession } from './follow-session';
import { runningChecks } from './running-checks';

const USER_ID = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
const expired = {
  access_token: 'header.payload.signature',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) - 3600,
  refresh_token: 'refresh-token',
  user: {
    id: USER_ID,
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-12-16T18:00:00Z',
  },
};

describe('runningChecks', () => {
  // A phone clock an hour ahead sees every new token as expired, so each
  // request of a check refreshes the session first.
  test('a refresh made by a check does not start another check', async () => {
    let refreshes = 0;
    let checks = 0;
    const client = createAppClient({
      url: 'http://127.0.0.1:54321',
      key: 'sb_publishable_test',
      storage: {
        getItem: async () => JSON.stringify(expired),
        setItem: async () => undefined,
        removeItem: async () => undefined,
      },
      fetch: async (input) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.includes('/token')) {
          refreshes += 1;
          return Response.json(expired);
        }
        return Response.json({ message: 'refused' }, { status: 403 });
      },
    });
    const running = runningChecks();
    const check = () => {
      checks += 1;
      void running.track(resolveMember(client));
    };
    const stop = followSession(client.auth, {
      onSession: () => {
        if (checks === 0) {
          check();
        }
      },
      onTokenRefreshed: () => {
        if (!running.any()) {
          check();
        }
      },
      onAuthOutage: () => undefined,
      onUnreachable: () => undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    stop();
    void client.auth.dispose();

    expect(refreshes).toBeGreaterThan(0);
    expect(checks).toBeLessThanOrEqual(2);
  });

  test('a check that ends, well or badly, stops counting', async () => {
    const running = runningChecks();
    const { promise, resolve } = Promise.withResolvers<string>();
    const tracked = running.track(promise);
    expect(running.any()).toBe(true);
    resolve('done');
    expect(await tracked).toBe('done');
    expect(running.any()).toBe(false);

    await running.track(Promise.reject(new Error('failed'))).catch(() => null);
    expect(running.any()).toBe(false);
  });
});
