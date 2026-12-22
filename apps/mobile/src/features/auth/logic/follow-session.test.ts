import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';

import { createAppClient } from '@/shared/supabase/create-app-client';
import { reportOnce } from '@cotizador/auth/failure-report';

import { followSession, type SessionAuth } from './follow-session';

const USER_ID = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
const STORAGE_KEY = 'sb-127-auth-token';
// Longer than auth-js retries a refresh, so one failed request ends them.
const PAST_THE_RETRIES_MS = 31_000;

const session = (expiresInSeconds: number): Session => ({
  access_token: 'header.payload.signature',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  refresh_token: 'refresh-token',
  user: {
    id: USER_ID,
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-12-16T18:00:00Z',
  },
});

const offline = () => {
  setSystemTime(new Date(Date.now() + PAST_THE_RETRIES_MS));
  throw new TypeError('Network request failed');
};
// Both forms of a gateway failure: a JSON body, and one that is not JSON.
const outage = (status: number, body: string) => () => {
  setSystemTime(new Date(Date.now() + PAST_THE_RETRIES_MS));
  return new Response(body, { status });
};
const online = () => Response.json(session(3600));
const rejected = () =>
  Response.json(
    { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' },
    { status: 400 },
  );

/** The app over one storage: a fresh client on every start and replacement. */
const app = (stored: Session | null, answer: () => Response) => {
  const data = new Map<string, string>();
  if (stored) {
    data.set(STORAGE_KEY, JSON.stringify(stored));
  }
  const server = { answer, requests: 0 };
  const log: string[] = [];
  const reports: unknown[] = [];
  const onAuthOutage = reportOnce((report) => reports.push(report));
  const start = () => {
    const client = createAppClient({
      url: 'http://127.0.0.1:54321',
      key: 'sb_publishable_test',
      storage: {
        getItem: async (key) => data.get(key) ?? null,
        setItem: async (key, value) => {
          data.set(key, value);
        },
        removeItem: async (key) => {
          data.delete(key);
        },
      },
      fetch: async () => {
        server.requests += 1;
        return server.answer();
      },
    });
    return new Promise<void>((resolve) => {
      const stop = followSession(client.auth, {
        onSession: (userId) => {
          log.push(userId ?? 'signed-out');
          stop();
          void client.auth.dispose();
          resolve();
        },
        onTokenRefreshed: () => undefined,
        onAuthOutage,
        onUnreachable: () => {
          log.push('unreachable');
          stop();
          void client.auth.dispose();
          resolve();
        },
        retryDelayMs: 1,
      });
    });
  };
  return { data, log, reports, server, start };
};

afterEach(() => {
  setSystemTime();
});

describe('followSession with the app client', () => {
  test('an offline start keeps the stored session, and a new client signs in once the network returns', async () => {
    const { data, log, reports, server, start } = app(session(-3600), offline);
    await start();
    expect(log).toEqual(['unreachable']);
    expect(data.has(STORAGE_KEY)).toBe(true);

    // At once: auth-js would answer its cached failure for 60 s in one client.
    server.answer = online;
    await start();
    expect(log).toEqual(['unreachable', USER_ID]);
    // A lack of network is not an outage.
    expect(reports).toEqual([]);
  });

  test('an Auth outage is reported once for every client of an app start', async () => {
    for (const [status, body] of [
      [502, '<html>Bad gateway</html>'],
      [503, JSON.stringify({ msg: 'No answer for +525500000001' })],
      [504, ''],
    ] as const) {
      const { data, log, reports, start } = app(
        session(-3600),
        outage(status, body),
      );
      await start();
      await start();
      expect(log).toEqual(['unreachable', 'unreachable']);
      expect(data.has(STORAGE_KEY)).toBe(true);
      expect(reports).toMatchObject([{ step: 'refresh', status }]);
      expect(reports).toHaveLength(1);
      expect(JSON.stringify(reports)).not.toContain('5500000001');
    }
  });

  test('a start without a stored session is signed out, with no request', async () => {
    const { log, server, start } = app(null, offline);
    await start();
    expect(log).toEqual(['signed-out']);
    expect(server.requests).toBe(0);
  });

  test('a session that Auth rejects is signed out and removed', async () => {
    const { data, log, start } = app(session(-3600), rejected);
    await start();
    expect(log).toEqual(['signed-out']);
    expect(data.size).toBe(0);
  });
});

type SessionAnswer = Awaited<ReturnType<SessionAuth['getSession']>>;
const unreachable: SessionAnswer = {
  data: { session: null },
  error: new AuthRetryableFetchError('Network request failed', 0),
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ignored = (_event: AuthChangeEvent, _value: Session | null): void =>
  undefined;

/** followSession with events and a getSession() answer that the test controls. */
const controlled = () => {
  const log: string[] = [];
  let emit = ignored;
  const { promise, resolve: answer } = Promise.withResolvers<SessionAnswer>();
  const stop = followSession(
    {
      getSession: () => promise,
      onAuthStateChange: (callback: typeof emit) => {
        emit = callback;
        return {
          data: {
            subscription: {
              id: 'test',
              callback,
              unsubscribe: () => {
                emit = ignored;
              },
            },
          },
        };
      },
    },
    {
      onSession: (userId) => {
        log.push(userId ?? 'signed-out');
      },
      onTokenRefreshed: () => {
        log.push('refreshed');
      },
      onAuthOutage: () => {
        log.push('outage');
      },
      onUnreachable: () => {
        log.push('unreachable');
      },
      retryDelayMs: 10,
    },
  );
  return {
    answer,
    emit: (event: AuthChangeEvent, value: Session | null) => {
      emit(event, value);
    },
    log,
    stop,
  };
};

describe('followSession with controlled events', () => {
  test('an event during the check wins over its answer', async () => {
    for (const [event, value, expected] of [
      ['SIGNED_OUT', null, ['signed-out']],
      ['SIGNED_IN', session(3600), [USER_ID]],
    ] as const) {
      const { answer, emit, log } = controlled();
      emit('INITIAL_SESSION', null);
      await wait(5);
      emit(event, value);
      answer(unreachable);
      await wait(30);
      expect(log).toEqual([...expected]);
    }
  });

  test('a session that could be refreshed by then signs in', async () => {
    const { answer, emit, log } = controlled();
    emit('INITIAL_SESSION', null);
    answer({ data: { session: session(3600) }, error: null });
    await wait(5);
    expect(log).toEqual([USER_ID]);
  });

  test('an event during the wait cancels the replacement', async () => {
    const { answer, emit, log } = controlled();
    emit('INITIAL_SESSION', null);
    answer(unreachable);
    await wait(5);
    emit('SIGNED_IN', session(3600));
    await wait(30);
    expect(log).toEqual([USER_ID]);
  });

  test('nothing happens after it stops, during the check or the wait', async () => {
    const checking = controlled();
    checking.emit('INITIAL_SESSION', null);
    await wait(5);
    checking.stop();
    checking.answer(unreachable);
    checking.emit('SIGNED_OUT', null);

    const waiting = controlled();
    waiting.emit('INITIAL_SESSION', null);
    waiting.answer(unreachable);
    await wait(5);
    waiting.stop();
    await wait(30);
    expect([...checking.log, ...waiting.log]).toEqual([]);
  });

  test('a token refresh reports the user, then the refresh', () => {
    const { emit, log } = controlled();
    emit('TOKEN_REFRESHED', session(3600));
    emit('USER_UPDATED', session(3600));
    expect(log).toEqual([USER_ID, 'refreshed', USER_ID]);
  });
});
