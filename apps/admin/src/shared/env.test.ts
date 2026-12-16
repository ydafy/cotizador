import { describe, expect, test } from 'bun:test';

import { deployEnvError, parseEnv } from './env';

const valid = {
  VITE_APP_ENV: 'local',
  VITE_SUPABASE_URL: 'http://127.0.0.1:55321',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'local-publishable-key',
  VITE_SENTRY_DSN: undefined,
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
        VITE_APP_ENV: appEnv,
        VITE_SUPABASE_URL: 'https://abc.supabase.co',
        VITE_SENTRY_DSN: 'https://key@o1.ingest.us.sentry.io/2',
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
    const result = parseEnv({ ...valid, VITE_SENTRY_DSN: '' });
    expect(result.ok && result.env.sentryDsn).toBeUndefined();
  });

  test('rejects an empty environment and names every missing variable', () => {
    expect(parseEnv({})).toEqual({
      ok: false,
      invalidVariables: [
        'VITE_APP_ENV',
        'VITE_SUPABASE_URL',
        'VITE_SUPABASE_PUBLISHABLE_KEY',
      ],
    });
  });

  test('rejects an empty required variable', () => {
    expect(parseEnv({ ...valid, VITE_SUPABASE_PUBLISHABLE_KEY: '' })).toEqual({
      ok: false,
      invalidVariables: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
    });
  });

  test('rejects an unknown app environment', () => {
    expect(parseEnv({ ...valid, VITE_APP_ENV: 'development' })).toEqual({
      ok: false,
      invalidVariables: ['VITE_APP_ENV'],
    });
  });

  test('rejects a Supabase URL that is not an http(s) URL', () => {
    for (const url of ['127.0.0.1:55321', 'ftp://abc.supabase.co']) {
      expect(parseEnv({ ...valid, VITE_SUPABASE_URL: url })).toEqual({
        ok: false,
        invalidVariables: ['VITE_SUPABASE_URL'],
      });
    }
  });

  test('rejects a Sentry DSN that is not an https URL', () => {
    for (const dsn of ['not-a-dsn', 'http://key@o1.ingest.sentry.io/2']) {
      expect(parseEnv({ ...valid, VITE_SENTRY_DSN: dsn })).toEqual({
        ok: false,
        invalidVariables: ['VITE_SENTRY_DSN'],
      });
    }
  });

  test('never puts a value in the result of a failure', () => {
    const result = parseEnv({
      ...valid,
      VITE_SUPABASE_URL: 'secret-looking-value',
    });
    expect(JSON.stringify(result)).not.toContain('secret-looking-value');
  });
});

describe('deployEnvError', () => {
  test('stops a Vercel build and names every invalid variable, never a value', () => {
    expect(
      deployEnvError(
        { VITE_SUPABASE_URL: 'secret-looking-value' },
        { VERCEL: '1' },
      ),
    ).toBe(
      'The deploy stops: these VITE_* variables are missing or invalid: ' +
        'VITE_APP_ENV, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. ' +
        'Set them in the Vercel project for this environment (docs/go-live.md).',
    );
  });

  test('lets a Vercel build with a valid environment continue', () => {
    expect(deployEnvError(valid, { VERCEL: '1' })).toBeUndefined();
  });

  test('lets a build outside Vercel continue, so the error screen can be tested', () => {
    for (const processEnv of [{}, { VERCEL: '' }]) {
      expect(deployEnvError({}, processEnv)).toBeUndefined();
    }
  });
});
