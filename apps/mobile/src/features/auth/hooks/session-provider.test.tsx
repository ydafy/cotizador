import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  mock,
  spyOn,
  test,
  type Mock,
} from 'bun:test';
import { act, useEffect, useSyncExternalStore } from 'react';

import type { FailureReport } from '@cotizador/auth/failure-report';
import type { SupabaseResponse } from '@cotizador/auth/membership';
import type { SessionState } from '@cotizador/auth/session-state';

const USER_ID = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
const COMPANY_ID = '5e4f3a2b-1c0d-4e8f-9a7b-8c6d3a2b1c0d';
const MEMBERSHIP_ID = '8c6d5e4f-3a2b-4c0d-9e8f-4a7b3a2b1c0d';

const session: Session = {
  access_token: 'header.payload.signature',
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'refresh-token',
  user: {
    id: USER_ID,
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-12-16T18:00:00Z',
  },
};

const offline: SupabaseResponse = {
  data: null,
  error: { message: 'Network request failed' },
  status: 0,
};
const claimed: SupabaseResponse = {
  data: {
    id: MEMBERSHIP_ID,
    company_id: COMPANY_ID,
    user_id: USER_ID,
    role: 'seller',
    status: 'active',
    display_name: 'Vendedor',
  },
  error: null,
  status: 200,
};

type AuthListener = (event: AuthChangeEvent, value: Session | null) => void;

/** One Supabase client whose events and answers the test controls. */
const fakeClient = (companyName: string) => {
  const listeners = new Set<AuthListener>();
  const checks: ((response: SupabaseResponse) => void)[] = [];
  const stored: { session: Session | null; error: Error | null } = {
    session,
    error: null,
  };
  const signOut: { error: Error | null } = { error: null };
  return {
    /** One entry per membership check; calling it answers that check. */
    checks,
    /** The provider's subscriptions to this client's Auth events. */
    listeners,
    /** What getSession() answers. */
    stored,
    /** How the next sign-out ends. */
    signOut,
    emit: (event: AuthChangeEvent, value: Session | null) => {
      for (const listener of listeners) {
        listener(event, value);
      }
    },
    /** What the provider gets from useSupabase(). */
    client: {
      auth: {
        getSession: async () => ({
          data: { session: stored.session },
          error: stored.error,
        }),
        onAuthStateChange: (listener: AuthListener) => {
          listeners.add(listener);
          return {
            data: {
              subscription: { unsubscribe: () => listeners.delete(listener) },
            },
          };
        },
        // It reports no SIGNED_OUT: the provider must not depend on it.
        signOut: async () => {
          if (!signOut.error) {
            stored.session = null;
          }
          return { error: signOut.error };
        },
      },
      rpc: (name: string) => {
        expect(name).toBe('claim_invitation');
        const { promise, resolve } = Promise.withResolvers<SupabaseResponse>();
        checks.push(resolve);
        return promise;
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { name: companyName },
              error: null,
              status: 200,
            }),
          }),
        }),
      }),
    },
  };
};
type FakeClient = ReturnType<typeof fakeClient>;

// The edges of the provider, as the mocked modules below see them.
const appState = {
  currentState: 'active',
  listeners: new Set<(state: string) => void>(),
};
const alerts: string[][] = [];
const reports: (FailureReport | undefined)[] = [];
const supabase = {
  clients: [] as FakeClient[],
  current: fakeClient(''),
  listeners: new Set<() => void>(),
};
const setCurrentClient = (client: FakeClient) => {
  supabase.clients.push(client);
  supabase.current = client;
  for (const listener of supabase.listeners) {
    listener();
  }
};
const replaceClient = () => {
  setCurrentClient(fakeClient('Concretos del cliente nuevo'));
};
const subscribeToClient = (listener: () => void) => {
  supabase.listeners.add(listener);
  return () => supabase.listeners.delete(listener);
};
const translation = { t: (key: string) => key };

// Bun keeps these mocks for every test file that runs later in the process, so
// they replace only modules that no other test file loads.
void mock.module('react-native', () => ({
  Alert: {
    alert: (...texts: string[]) => {
      alerts.push(texts);
    },
  },
  AppState: {
    get currentState() {
      return appState.currentState;
    },
    addEventListener: (_type: string, listener: (state: string) => void) => {
      appState.listeners.add(listener);
      return { remove: () => appState.listeners.delete(listener) };
    },
  },
}));
void mock.module('@/shared/supabase/supabase-context', () => ({
  useSupabase: () =>
    useSyncExternalStore(subscribeToClient, () => supabase.current.client),
  useReplaceSupabase: () => replaceClient,
}));
void mock.module('react-i18next', () => ({
  useTranslation: () => translation,
}));
void mock.module('../lib/report-auth-failure', () => ({
  reportAuthFailure: (report: FailureReport | undefined) => {
    reports.push(report);
  },
}));

/**
 * The little that react-dom asks of a browser. The provider renders no DOM
 * node, so these stubs are enough, and the app needs no DOM library such as
 * jsdom for one test. A component that renders an element would need one.
 */
const stubDom = () => {
  const globals = {
    IS_REACT_ACT_ENVIRONMENT: true,
    window: globalThis,
    HTMLIFrameElement: class {
      readonly tagName = 'IFRAME';
    },
  };
  const originals = Object.keys(globals).map(
    (name) =>
      [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  Object.assign(globalThis, globals);
  const container = {
    nodeType: 1,
    tagName: 'DIV',
    nodeName: 'DIV',
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    addEventListener: () => undefined,
    ownerDocument: {
      nodeType: 9,
      addEventListener: () => undefined,
      activeElement: null,
      defaultView: globalThis,
    },
    textContent: '',
  };
  return {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stub with only what react-dom reads
    container: container as unknown as Element,
    restore: () => {
      for (const [name, original] of originals) {
        if (original) {
          Object.defineProperty(globalThis, name, original);
        } else {
          Reflect.deleteProperty(globalThis, name);
        }
      }
    },
  };
};

const { SessionProvider, useSession } = await import('./session-provider');
// After the provider and its libraries, which must load as they do in the app,
// and before react-dom, which reads the globals while it loads.
const dom = stubDom();
const { createRoot } = await import('react-dom/client');

// Kept from before the fake timers, to let promises settle under them.
const realSetImmediate = setImmediate;

/** Runs a change and everything that follows from it without time passing. */
const step = (change: () => void) =>
  act(async () => {
    change();
    await new Promise((resolve) => {
      realSetImmediate(resolve);
    });
  });
const advance = (ms: number) =>
  step(() => {
    jest.advanceTimersByTime(ms);
  });

/** Expects the next check of the current client exactly `ms` from now. */
const nextCheckAfter = async (ms: number) => {
  const { checks } = supabase.current;
  const before = checks.length;
  await advance(ms - 1);
  expect(checks).toHaveLength(before);
  await advance(1);
  expect(checks).toHaveLength(before + 1);
};

/** Every check that any client got since the test started. */
const checkCount = () =>
  supabase.clients.reduce((sum, { checks }) => sum + checks.length, 0);

/** Expects no check of any client until something else asks for one. */
const nothingPlanned = async () => {
  const before = checkCount();
  await advance(600_000);
  expect(checkCount()).toBe(before);
};

type SessionValue = ReturnType<typeof useSession>;

let unmount = async (): Promise<void> => undefined;

/** Renders the real provider over a new client, with nobody signed in yet. */
const start = async () => {
  const first = fakeClient('Concretos de Prueba');
  setCurrentClient(first);
  const seen: SessionValue[] = [];
  const Probe = () => {
    const value = useSession();
    useEffect(() => {
      seen.push(value);
    }, [value]);
    return null;
  };
  const root = createRoot(dom.container);
  unmount = async () => {
    unmount = async () => undefined;
    await step(() => {
      root.unmount();
    });
  };
  await step(() => {
    root.render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
  });

  const latest = (): SessionValue => {
    const value = seen.at(-1);
    if (!value) {
      throw new Error('The provider rendered nothing');
    }
    return value;
  };
  /** Answers the newest check of the current client, or an older one. */
  const answer = (
    response: SupabaseResponse,
    { checks }: FakeClient = supabase.current,
    index = checks.length - 1,
  ) =>
    step(() => {
      const check = checks[index];
      if (!check) {
        throw new Error(`No check ${index} to answer`);
      }
      check(response);
    });
  const signIn = () =>
    step(() => {
      supabase.current.emit('SIGNED_IN', session);
    });
  return {
    answer,
    first,
    latest,
    nextCheckAfter,
    nothingPlanned,
    signIn,
    state: () => latest().state,
    /** Every status since the start, without repeats in a row. */
    statuses: () =>
      seen
        .map(({ state }) => state.status)
        .filter((status, index, all) => status !== all[index - 1]),
    /** Signs in and fails two checks, so the next pause would be 10 s. */
    failTwice: async () => {
      await signIn();
      await answer(offline);
      await nextCheckAfter(5_000);
      await answer(offline);
    },
    returned: () =>
      step(() => {
        for (const state of ['background', 'active']) {
          for (const listener of appState.listeners) {
            listener(state);
          }
        }
      }),
  };
};

const memberOf = (companyName: string): SessionState => ({
  status: 'member',
  member: {
    id: MEMBERSHIP_ID,
    companyId: COMPANY_ID,
    userId: USER_ID,
    role: 'seller',
    displayName: 'Vendedor',
    companyName,
  },
});

describe('SessionProvider', () => {
  let random: Mock<typeof Math.random>;
  beforeEach(() => {
    jest.useFakeTimers();
    // No random variation: every pause has its full length.
    random = spyOn(Math, 'random').mockReturnValue(0);
    supabase.clients = [];
    alerts.length = 0;
    reports.length = 0;
  });
  afterEach(async () => {
    await unmount();
    random.mockRestore();
    jest.useRealTimers();
  });
  afterAll(() => {
    dom.restore();
  });

  test('a return checks again without leaving the member, and restarts the pauses', async () => {
    const app = await start();
    await app.failTwice();
    await app.returned();
    expect(app.first.checks).toHaveLength(3);
    await app.answer(offline);
    await app.nextCheckAfter(5_000);
    await app.answer(claimed);
    expect(app.state()).toEqual(memberOf('Concretos de Prueba'));

    const before = app.statuses();
    await app.returned();
    expect(app.first.checks).toHaveLength(5);
    await app.answer(offline);
    expect(app.state()).toEqual(memberOf('Concretos de Prueba'));
    // The silent check that failed is repeated once.
    await app.nextCheckAfter(15_000);
    await app.answer(claimed);
    await app.nothingPlanned();
    expect(app.statuses()).toEqual(before);
    expect(before).toEqual(['loading', 'checking', 'failed', 'member']);
  });

  test('"Reintentar" checks at once, and restarts the pauses', async () => {
    const app = await start();
    await app.failTwice();
    expect(app.state()).toEqual({ status: 'failed', error: 'network' });
    await step(() => {
      app.latest().retry();
    });
    expect(app.state()).toEqual({ status: 'checking' });
    expect(app.first.checks).toHaveLength(3);
    await app.answer(offline);
    expect(app.state()).toEqual({ status: 'failed', error: 'network' });
    await app.nextCheckAfter(5_000);
  });

  test('a sign-out leaves, stops the checks, and restarts the pauses', async () => {
    const app = await start();
    await app.failTwice();
    await step(() => {
      app.latest().signOut();
    });
    expect(app.state()).toEqual({ status: 'signed-out' });
    await app.nothingPlanned();
    expect(alerts).toEqual([]);
    expect(reports).toEqual([]);

    await app.signIn();
    await app.answer(offline);
    await app.nextCheckAfter(5_000);
  });

  test('a sign-out that fails alerts, reports, and keeps the session', async () => {
    const app = await start();
    await app.signIn();
    await app.answer(claimed);
    app.first.signOut.error = new Error('storage is locked');
    await step(() => {
      app.latest().signOut();
    });
    expect(app.state()).toEqual(memberOf('Concretos de Prueba'));
    expect(alerts).toEqual([
      ['auth.signOutFailed.title', 'auth.signOutFailed.message'],
    ]);
    expect(reports).toEqual([
      { step: 'signOut', message: 'storage is locked' },
    ]);
  });

  test('a client that cannot reach Auth is replaced, and no longer counts', async () => {
    const app = await start();
    // A check of the old client is still running when it is replaced.
    await app.signIn();
    app.first.stored.session = null;
    app.first.stored.error = new AuthRetryableFetchError('No network', 0);
    await step(() => {
      app.first.emit('INITIAL_SESSION', null);
    });
    // The pause starts once getSession() answers.
    await advance(0);
    await advance(2_999);
    expect(supabase.clients).toHaveLength(1);
    await advance(1);
    expect(supabase.clients).toHaveLength(2);
    expect(app.first.listeners.size).toBe(0);

    const { current: second } = supabase;
    expect(second.checks).toHaveLength(1);
    await app.answer(claimed, app.first);
    await step(() => {
      app.first.emit('SIGNED_OUT', null);
    });
    expect(app.state()).toEqual({ status: 'checking' });

    await app.answer(claimed);
    expect(app.state()).toEqual(memberOf('Concretos del cliente nuevo'));
    expect(app.first.checks).toHaveLength(1);
    await step(() => {
      second.emit('SIGNED_OUT', null);
    });
    expect(app.state()).toEqual({ status: 'signed-out' });
  });

  test('an Auth outage is reported once, however many clients meet it', async () => {
    const app = await start();
    for (const count of [1, 2]) {
      const { stored, emit } = supabase.current;
      stored.session = null;
      stored.error = new AuthRetryableFetchError('no healthy upstream', 503);
      await step(() => {
        emit('INITIAL_SESSION', null);
      });
      await advance(0);
      await advance(3_000);
      expect(supabase.clients).toHaveLength(count + 1);
    }
    expect(app.state()).toEqual({ status: 'loading' });
    expect(reports).toEqual([
      {
        step: 'refresh',
        name: 'AuthRetryableFetchError',
        status: 503,
        message: 'no healthy upstream',
      },
    ]);
  });

  test('a check that keeps failing is reported once, until one works', async () => {
    const broken: SupabaseResponse = {
      data: null,
      error: { message: 'column does not exist', code: '42703' },
      status: 400,
    };
    const report = {
      step: 'load',
      status: 400,
      code: '42703',
      message: 'column does not exist',
    } as const;
    const app = await start();
    await app.signIn();
    await app.answer(broken);
    await app.returned();
    await app.answer(broken);
    expect(reports).toEqual([report]);
    await app.returned();
    await app.answer(claimed);
    await app.returned();
    await app.answer(broken);
    expect(reports).toEqual([report, report]);
  });

  test('the late answer of an older check plans nothing', async () => {
    const app = await start();
    await app.signIn();
    await app.answer(claimed);
    await app.returned();
    await app.returned();
    expect(app.first.checks).toHaveLength(3);
    await app.answer(claimed);
    await app.answer(offline, app.first, 1);
    await app.nothingPlanned();
  });

  test('a token refresh replaces the planned check', async () => {
    const app = await start();
    await app.signIn();
    await app.answer(offline);
    await step(() => {
      app.first.emit('TOKEN_REFRESHED', session);
    });
    expect(app.first.checks).toHaveLength(2);
    // A refresh while a check runs asks for no other one, or a phone whose
    // clock is ahead would never stop.
    await step(() => {
      app.first.emit('TOKEN_REFRESHED', session);
    });
    expect(app.first.checks).toHaveLength(2);
    // Its own check is slower than every pause.
    await app.nothingPlanned();
  });

  test('an unmount cancels the planned check and stops listening', async () => {
    const app = await start();
    await app.signIn();
    await app.answer(offline);
    expect(jest.getTimerCount()).toBe(1);
    await unmount();
    // React ignores a check asked after the unmount, so only the timer shows.
    expect(jest.getTimerCount()).toBe(0);
    expect(appState.listeners.size).toBe(0);
    expect(app.first.listeners.size).toBe(0);
    await app.signIn();
    await app.nothingPlanned();
  });
});
