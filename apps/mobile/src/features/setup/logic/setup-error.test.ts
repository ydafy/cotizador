import { describe, expect, test } from 'bun:test';

import { REQUEST_TIMEOUT_MESSAGE } from '@/shared/supabase/request-timeout';

import { describeSetupFailure, setupErrorKey } from './setup-error';

describe('setupErrorKey', () => {
  test('an RLS refusal or a missing grant is notAllowed', () => {
    expect(
      setupErrorKey(
        { code: '42501', message: 'permission denied for table materials' },
        401,
      ),
    ).toBe('notAllowed');
  });

  test('a failed connection is network, a request the app gave up on is timeout', () => {
    expect(
      setupErrorKey(
        { name: 'TypeError', message: 'Network request failed' },
        undefined,
      ),
    ).toBe('network');
    expect(setupErrorKey({ message: 'fetch failed' }, 0)).toBe('network');
    expect(
      setupErrorKey({ message: `AbortError: ${REQUEST_TIMEOUT_MESSAGE}` }, 0),
    ).toBe('timeout');
  });

  test('anything else is unknown', () => {
    expect(setupErrorKey({ code: 'XX000', message: 'boom' }, 500)).toBe(
      'unknown',
    );
    expect(setupErrorKey('not an error', 500)).toBe('unknown');
  });
});

describe('describeSetupFailure', () => {
  test('keeps the status and the code, never the message', () => {
    expect(
      describeSetupFailure(
        { code: 'XX000', message: 'failed for Cemento CPC 40' },
        500,
      ),
    ).toEqual({ step: 'load', status: 500, code: 'XX000' });
    expect(describeSetupFailure(new Error('x'))).toEqual({ step: 'load' });
  });
});
