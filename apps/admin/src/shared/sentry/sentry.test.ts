import { describe, expect, test } from 'bun:test';

import { createSentryReporting, type SentryOptions } from './sentry';

const DSN = 'https://k@o1.ingest.sentry.io/2';
const TRACING = { name: 'BrowserTracing' };

const fakeSdk = () => {
  const calls: SentryOptions[] = [];
  return {
    calls,
    sdk: {
      init: (options: SentryOptions) => {
        calls.push(options);
      },
      browserTracingIntegration: () => TRACING,
    },
  };
};

describe('createSentryReporting', () => {
  test('stays off without a DSN', () => {
    const { calls, sdk } = fakeSdk();
    expect(
      createSentryReporting(sdk).init({ dsn: undefined, appEnv: 'production' }),
    ).toBe(false);
    expect(calls).toEqual([]);
  });

  test('in production: environment tag, no PII, no replay, 10% traces', () => {
    const { calls, sdk } = fakeSdk();
    expect(
      createSentryReporting(sdk).init({ dsn: DSN, appEnv: 'production' }),
    ).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      dsn: DSN,
      environment: 'production',
      sendDefaultPii: false,
      tracesSampleRate: 0.1,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
      integrations: [TRACING],
    });
  });

  test('outside production: no traces and no tracing integration', () => {
    for (const appEnv of ['local', 'staging'] as const) {
      const { calls, sdk } = fakeSdk();
      createSentryReporting(sdk).init({ dsn: DSN, appEnv });
      expect(calls[0]).toMatchObject({
        environment: appEnv,
        tracesSampleRate: 0,
        integrations: [],
      });
    }
  });

  test('initializes once', () => {
    const { calls, sdk } = fakeSdk();
    const reporting = createSentryReporting(sdk);
    reporting.init({ dsn: DSN, appEnv: 'staging' });
    reporting.init({ dsn: DSN, appEnv: 'staging' });
    expect(calls).toHaveLength(1);
  });

  test('never throws when the SDK fails', () => {
    const reporting = createSentryReporting({
      init: () => {
        throw new Error('blocked by the browser');
      },
      browserTracingIntegration: () => TRACING,
    });
    expect(reporting.init({ dsn: DSN, appEnv: 'staging' })).toBe(false);
  });

  test('drops the user and request data from every event', () => {
    const { calls, sdk } = fakeSdk();
    createSentryReporting(sdk).init({ dsn: DSN, appEnv: 'staging' });
    const event = {
      message: 'boom',
      user: { email: 'a@b.mx' },
      request: { url: 'x' },
    };
    expect(calls[0]?.beforeSend(event)).toEqual({ message: 'boom' });
  });
});
