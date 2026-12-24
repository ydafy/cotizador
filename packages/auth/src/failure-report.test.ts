import { describe, expect, test } from 'bun:test';

import {
  describeFailure,
  failureEvent,
  newFailures,
  reportOnce,
} from './failure-report';

const PHONE = '+525500000001';
const TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMiLCJwaG9uZSI6IjUyNTUwMDAwMDAwMSJ9.c2lnbmF0dXJlLXZhbHVl';

describe('describeFailure', () => {
  test('keeps the step, name, status and code', () => {
    const error = Object.assign(new Error('Unexpected failure'), {
      name: 'AuthApiError',
      status: 500,
      code: 'unexpected_failure',
    });
    expect(describeFailure('verify', error)).toEqual({
      step: 'verify',
      name: 'AuthApiError',
      status: 500,
      code: 'unexpected_failure',
      message: 'Unexpected failure',
    });
  });

  test('never holds a URL, which can carry a short token', () => {
    const error = Object.assign(
      new Error(
        'upstream https://ref.supabase.co/auth/v1/token?refresh_token=abc123def456 failed',
      ),
      { status: 503 },
    );
    expect(describeFailure('refresh', error).message).toBe(
      'upstream [url] failed',
    );
  });

  test('never holds a phone number or a token', () => {
    const error = Object.assign(
      new Error(
        `Error sending code to ${PHONE} (525500000001, 55 0000 0001) with ${TOKEN} and refresh token abcdefghijklmnopqrstuvwxyz0123456789`,
      ),
      { name: 'AuthApiError', status: 500, code: 'sms_send_failed' },
    );
    const text = JSON.stringify(describeFailure('send', error));
    for (const secret of [
      PHONE,
      '525500000001',
      '55 0000 0001',
      '0000',
      TOKEN,
      'eyJ',
      'abcdefghijklmnopqrstuvwxyz0123456789',
    ]) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('sms_send_failed');
  });

  test('takes the HTTP status from the response when the error has none', () => {
    expect(
      describeFailure('load', { code: 'XX000', message: 'boom' }, 500),
    ).toEqual({ step: 'load', status: 500, code: 'XX000', message: 'boom' });
  });

  test('describes a value that is not an error', () => {
    expect(describeFailure('load', 'x')).toEqual({ step: 'load' });
  });
});

test('newFailures passes a repeated failure once, and again after a success', () => {
  const isNew = newFailures();
  const answers = ['down', 'down', 'other', 'other', null, 'other', null];
  expect(answers.map(isNew)).toEqual([
    true,
    false,
    true,
    false,
    false,
    true,
    false,
  ]);
});

test('reportOnce sends only the first report', () => {
  const sent: unknown[] = [];
  const report = reportOnce((value) => sent.push(value));
  report({ step: 'refresh', status: 502 });
  report({ step: 'refresh', status: 503 });
  expect(sent).toEqual([{ step: 'refresh', status: 502 }]);
});

describe('failureEvent', () => {
  test('a failed send names its channel, and each channel is its own issue', () => {
    for (const channel of ['whatsapp', 'sms'] as const) {
      const report = { step: 'send', status: 500, channel } as const;
      expect(failureEvent(report)).toEqual({
        message: 'Sign-in step send failed',
        context: {
          level: 'warning',
          tags: { authStep: 'send', sendChannel: channel },
          fingerprint: ['{{ default }}', channel],
          extra: report,
        },
      });
    }
  });

  test('another step has no channel, and Sentry groups it as before', () => {
    const report = { step: 'load', status: 500 } as const;
    expect(failureEvent(report)).toEqual({
      message: 'Sign-in step load failed',
      context: {
        level: 'warning',
        tags: { authStep: 'load' },
        extra: report,
      },
    });
  });
});
