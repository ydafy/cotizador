import { describe, expect, test } from 'bun:test';

import { createSentryReporting, type SentryOptions } from './sentry';

const fakeSdk = () => {
  const calls: SentryOptions[] = [];
  return {
    calls,
    sdk: {
      init: (options: SentryOptions) => {
        calls.push(options);
      },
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
      createSentryReporting(sdk).init({
        dsn: 'https://k@o1.ingest.sentry.io/2',
        appEnv: 'production',
      }),
    ).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      environment: 'production',
      sendDefaultPii: false,
      tracesSampleRate: 0.1,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
    });
  });

  test('outside production: no traces', () => {
    for (const appEnv of ['local', 'staging'] as const) {
      const { calls, sdk } = fakeSdk();
      createSentryReporting(sdk).init({
        dsn: 'https://k@o1.ingest.sentry.io/2',
        appEnv,
      });
      expect(calls[0]).toMatchObject({
        environment: appEnv,
        tracesSampleRate: 0,
      });
    }
  });

  test('initializes once', () => {
    const { calls, sdk } = fakeSdk();
    const reporting = createSentryReporting(sdk);
    reporting.init({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      appEnv: 'staging',
    });
    reporting.init({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      appEnv: 'staging',
    });
    expect(calls).toHaveLength(1);
  });

  test('never throws when the SDK fails', () => {
    const reporting = createSentryReporting({
      init: () => {
        throw new Error('native module missing');
      },
    });
    expect(
      reporting.init({
        dsn: 'https://k@o1.ingest.sentry.io/2',
        appEnv: 'staging',
      }),
    ).toBe(false);
  });

  test('drops the user and request data from every event', () => {
    const { calls, sdk } = fakeSdk();
    createSentryReporting(sdk).init({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      appEnv: 'staging',
    });
    const event = {
      message: 'boom',
      user: { email: 'a@b.mx' },
      request: { url: 'x' },
    };
    expect(calls[0]?.beforeSend(event)).toEqual({ message: 'boom' });
  });
});
