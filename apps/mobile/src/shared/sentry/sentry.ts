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
  beforeBreadcrumb: typeof stripBreadcrumbQuery;
  beforeSendTransaction: typeof stripTransactionUrls;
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

// A request URL can carry personal data in its query, such as a phone in a
// PostgREST filter. Sentry records request URLs in breadcrumbs and spans.
const withoutQuery = (url: string): string => url.replace(/[?#].*$/s, '');

// A URL inside free text, such as a span description "GET https://...?a=b".
const textWithoutQueries = (text: string): string =>
  text.replace(/(\bhttps?:\/\/[^\s?#]*)[?#]\S*/g, '$1');

const REQUEST_CATEGORIES = new Set(['fetch', 'xhr', 'http']);

/** Drops the query string and fragment from a request breadcrumb's URL. */
export const stripBreadcrumbQuery = <
  T extends { category?: string; data?: { [key: string]: unknown } },
>(
  breadcrumb: T,
): T => {
  const url = breadcrumb.data?.url;
  if (
    !REQUEST_CATEGORIES.has(breadcrumb.category ?? '') ||
    typeof url !== 'string'
  ) {
    return breadcrumb;
  }
  return {
    ...breadcrumb,
    data: { ...breadcrumb.data, url: withoutQuery(url) },
  };
};

const URL_KEYS = ['url', 'http.url', 'url.full'];
const QUERY_KEYS = new Set([
  'http.query',
  'url.query',
  'http.fragment',
  'url.fragment',
]);

const stripSpanData = (data: {
  [key: string]: unknown;
}): { [key: string]: unknown } =>
  Object.fromEntries(
    Object.entries(data)
      .filter(([key]) => !QUERY_KEYS.has(key))
      .map(([key, value]) => [
        key,
        URL_KEYS.includes(key) && typeof value === 'string'
          ? withoutQuery(value)
          : value,
      ]),
  );

interface SpanLike {
  description?: string;
  data?: { [key: string]: unknown };
}

const stripSpan = <S extends SpanLike>(span: S): S => ({
  ...span,
  ...(span.description !== undefined
    ? { description: textWithoutQueries(span.description) }
    : {}),
  ...(span.data ? { data: stripSpanData(span.data) } : {}),
});

/**
 * Drops the request data and every URL query string and fragment from a
 * transaction (production tracing) before it is sent: the spans' URLs and
 * descriptions, and the trace context's data.
 */
export const stripTransactionUrls = <
  T extends {
    request?: unknown;
    spans?: SpanLike[];
    contexts?: { trace?: SpanLike; [key: string]: unknown };
  },
>(
  event: T,
): Omit<T, 'request'> => {
  const { request: _request, ...rest } = event;
  const trace = rest.contexts?.trace;
  return {
    ...rest,
    ...(rest.spans ? { spans: rest.spans.map(stripSpan) } : {}),
    ...(rest.contexts && trace
      ? { contexts: { ...rest.contexts, trace: stripSpan(trace) } }
      : {}),
  };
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
        beforeBreadcrumb: stripBreadcrumbQuery,
        beforeSendTransaction: stripTransactionUrls,
      });
      initialized = true;
    } catch {
      // Reporting must never break the app.
    }
    return initialized;
  };

  return { init };
}
