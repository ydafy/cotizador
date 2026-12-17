import { describe, expect, test } from 'bun:test';

import {
  createSentryReporting,
  stripBreadcrumbQuery,
  stripTransactionUrls,
  type SentryOptions,
} from './sentry';

const PHONE_URL =
  'http://127.0.0.1:54321/rest/v1/memberships?select=id&phone_e164=eq.%2B525500000001#x';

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

  test('strips query strings from breadcrumbs and transactions', () => {
    const { calls, sdk } = fakeSdk();
    createSentryReporting(sdk).init({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      appEnv: 'production',
    });
    expect(calls[0]?.beforeBreadcrumb).toBe(stripBreadcrumbQuery);
    expect(calls[0]?.beforeSendTransaction).toBe(stripTransactionUrls);
  });
});

describe('stripBreadcrumbQuery', () => {
  test('drops the query and fragment of a fetch, xhr or http breadcrumb URL', () => {
    for (const category of ['fetch', 'xhr', 'http']) {
      const crumb = {
        type: 'http',
        category,
        data: { method: 'GET', url: PHONE_URL, status_code: 200 },
      };
      const stripped = stripBreadcrumbQuery(crumb);
      expect(stripped).toEqual({
        type: 'http',
        category,
        data: {
          method: 'GET',
          url: 'http://127.0.0.1:54321/rest/v1/memberships',
          status_code: 200,
        },
      });
      expect(JSON.stringify(stripped)).not.toContain('5500000001');
    }
  });

  test('leaves other breadcrumbs and a URL without a query as they are', () => {
    const navigation = {
      category: 'navigation',
      data: { from: '/', to: '/team?x=1' },
    };
    expect(stripBreadcrumbQuery(navigation)).toEqual(navigation);
    const plain = { category: 'fetch', data: { url: 'https://a.mx/b' } };
    expect(stripBreadcrumbQuery(plain)).toEqual(plain);
    const noData = { category: 'xhr', message: 'x' };
    expect(stripBreadcrumbQuery(noData)).toEqual(noData);
  });
});

describe('stripTransactionUrls', () => {
  test('drops query strings from span URLs and descriptions, and the request', () => {
    const event = {
      type: 'transaction',
      transaction: 'team',
      request: { url: PHONE_URL },
      contexts: {
        trace: {
          trace_id: 't',
          data: {
            url: PHONE_URL,
            'http.query': '?phone_e164=eq.%2B525500000001',
          },
        },
      },
      spans: [
        {
          span_id: 's',
          description: `GET ${PHONE_URL}`,
          data: {
            url: PHONE_URL,
            'http.url': PHONE_URL,
            'url.full': PHONE_URL,
            'http.query': '?phone_e164=eq.%2B525500000001',
            'url.query': 'phone_e164=eq.%2B525500000001',
            'http.fragment': 'x',
            'url.fragment': 'x',
            'http.method': 'GET',
          },
        },
        { span_id: 'u', description: 'render' },
      ],
    };
    const base = 'http://127.0.0.1:54321/rest/v1/memberships';
    const stripped: unknown = stripTransactionUrls(event);
    expect(stripped).toEqual({
      type: 'transaction',
      transaction: 'team',
      contexts: { trace: { trace_id: 't', data: { url: base } } },
      spans: [
        {
          span_id: 's',
          description: `GET ${base}`,
          data: {
            url: base,
            'http.url': base,
            'url.full': base,
            'http.method': 'GET',
          },
        },
        { span_id: 'u', description: 'render' },
      ],
    });
    expect(JSON.stringify(stripped)).not.toContain('5500000001');
  });
});
