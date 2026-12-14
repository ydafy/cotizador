/**
 * Crash reporting setup (odd/tasks/setup.md, S11). Reports only when the build
 * has a DSN, tags the environment with APP_ENV, never sends personal data, and
 * records no session replay. The SDK is injected so Bun tests run this module
 * without React Native. Never throws: reporting must not break the app.
 */
import type { AppEnv } from '../env';

export interface SentryOptions {
  dsn: string;
  environment: AppEnv;
  sendDefaultPii: false;
  tracesSampleRate: number;
  replaysSessionSampleRate: 0;
  replaysOnErrorSampleRate: 0;
  beforeSend: typeof stripPersonalData;
}

/** The subset of `@sentry/react-native` this module uses. */
export interface SentrySdk {
  init(options: SentryOptions): unknown;
}

/** Removes the user and request data from an event before it is sent. */
export const stripPersonalData = <
  T extends { user?: unknown; request?: unknown },
>(
  event: T,
): Omit<T, 'user' | 'request'> => {
  const { user: _user, request: _request, ...rest } = event;
  return rest;
};

/** The free plan's span quota: sample 10% in production and none elsewhere. */
const tracesSampleRateFor = (appEnv: AppEnv): number =>
  appEnv === 'production' ? 0.1 : 0;

export function createSentryReporting(sdk: SentrySdk) {
  let initialized = false;

  /** Initializes the SDK once when a DSN is set. Returns whether reporting is on. */
  const init = ({
    dsn,
    appEnv,
  }: {
    dsn: string | undefined;
    appEnv: AppEnv;
  }): boolean => {
    if (initialized) {
      return true;
    }
    if (!dsn) {
      return false;
    }
    try {
      sdk.init({
        dsn,
        environment: appEnv,
        sendDefaultPii: false,
        tracesSampleRate: tracesSampleRateFor(appEnv),
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        beforeSend: stripPersonalData,
      });
      initialized = true;
    } catch {
      // Reporting must never break the app.
    }
    return initialized;
  };

  return { init };
}
