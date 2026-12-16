import { describe, expect, test } from 'bun:test';

import { parseEnv } from './env';

const valid = {
  EXPO_PUBLIC_APP_ENV: 'local',
  EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'local-publishable-key',
  EXPO_PUBLIC_SENTRY_DSN: undefined,
};

describe('parseEnv', () => {
  test('accepts a complete local environment without a Sentry DSN', () => {
    expect(parseEnv(valid)).toEqual({
      ok: true,
      env: {
        appEnv: 'local',
        supabaseUrl: 'http://127.0.0.1:55321',
        supabasePublishableKey: 'local-publishable-key',
        sentryDsn: undefined,
      },
    });
  });

  test('accepts staging and production with a Sentry DSN', () => {
    for (const appEnv of ['staging', 'production'] as const) {
      const result = parseEnv({
        ...valid,
        EXPO_PUBLIC_APP_ENV: appEnv,
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
        EXPO_PUBLIC_SENTRY_DSN: 'https://key@o1.ingest.us.sentry.io/2',
      });
      expect(result).toEqual({
        ok: true,
        env: {
          appEnv,
          supabaseUrl: 'https://abc.supabase.co',
          supabasePublishableKey: 'local-publishable-key',
          sentryDsn: 'https://key@o1.ingest.us.sentry.io/2',
        },
      });
    }
  });

  test('treats an empty Sentry DSN as not set', () => {
    const result = parseEnv({ ...valid, EXPO_PUBLIC_SENTRY_DSN: '' });
    expect(result.ok && result.env.sentryDsn).toBeUndefined();
  });

  test('rejects an empty environment and names every missing variable', () => {
    expect(parseEnv({})).toEqual({
      ok: false,
      invalidVariables: [
        'EXPO_PUBLIC_APP_ENV',
        'EXPO_PUBLIC_SUPABASE_URL',
        'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      ],
    });
  });

  test('rejects an unknown app environment', () => {
    expect(parseEnv({ ...valid, EXPO_PUBLIC_APP_ENV: 'development' })).toEqual({
      ok: false,
      invalidVariables: ['EXPO_PUBLIC_APP_ENV'],
    });
  });

  test('rejects a Supabase URL that is not a URL and an empty publishable key', () => {
    expect(
      parseEnv({
        ...valid,
        EXPO_PUBLIC_SUPABASE_URL: '127.0.0.1:55321',
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      }),
    ).toEqual({
      ok: false,
      invalidVariables: [
        'EXPO_PUBLIC_SUPABASE_URL',
        'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      ],
    });
  });

  test('rejects a Sentry DSN that is not a URL', () => {
    expect(parseEnv({ ...valid, EXPO_PUBLIC_SENTRY_DSN: 'not-a-dsn' })).toEqual(
      { ok: false, invalidVariables: ['EXPO_PUBLIC_SENTRY_DSN'] },
    );
  });
});
