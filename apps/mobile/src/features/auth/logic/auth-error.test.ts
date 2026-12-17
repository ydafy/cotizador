import { describe, expect, test } from 'bun:test';

import { authErrorKey } from './auth-error';

// Shapes observed from the local stack's Auth (odd/tasks/companies-roles-invitations.md, T4).
const authApiError = (status: number, code: string, message: string) =>
  Object.assign(new Error(message), { name: 'AuthApiError', status, code });

const hookRefusal = authApiError(
  403,
  'unknown',
  'Necesitas una invitación vigente para entrar. Pídela al dueño de tu empresa.',
);

describe('authErrorKey', () => {
  test("a 403 when asking for a code is the hook's refusal", () => {
    expect(authErrorKey('send', hookRefusal)).toBe('notInvited');
  });

  test('a wrong or expired code is invalidCode', () => {
    expect(
      authErrorKey(
        'verify',
        authApiError(403, 'otp_expired', 'Token has expired or is invalid'),
      ),
    ).toBe('invalidCode');
  });

  test('too many requests is rateLimited at any step', () => {
    const limited = authApiError(
      429,
      'over_sms_send_rate_limit',
      'For security purposes, you can only request this after 59 seconds.',
    );
    expect(authErrorKey('send', limited)).toBe('rateLimited');
    expect(authErrorKey('verify', limited)).toBe('rateLimited');
    expect(
      authErrorKey(
        'verify',
        authApiError(
          429,
          'over_request_rate_limit',
          'Request rate limit reached',
        ),
      ),
    ).toBe('rateLimited');
  });

  test('a failed fetch is network', () => {
    const retryable = Object.assign(new Error('Failed to fetch'), {
      name: 'AuthRetryableFetchError',
      status: 0,
    });
    expect(authErrorKey('send', retryable)).toBe('network');
    expect(
      authErrorKey('verify', new TypeError('Network request failed')),
    ).toBe('network');
    // PostgREST reports a failed fetch as an error with HTTP status 0.
    expect(
      authErrorKey(
        'load',
        { message: 'TypeError: Network request failed', code: '' },
        0,
      ),
    ).toBe('network');
  });

  test('signing out has its own step: a 403 there is unknown, a failed fetch is network', () => {
    expect(authErrorKey('signOut', hookRefusal)).toBe('unknown');
    expect(
      authErrorKey('signOut', new TypeError('Network request failed')),
    ).toBe('network');
  });

  test('anything else is unknown', () => {
    expect(
      authErrorKey(
        'send',
        authApiError(
          400,
          'validation_failed',
          "Invalid channel, supported values are 'sms' or 'whatsapp'.",
        ),
      ),
    ).toBe('unknown');
    expect(authErrorKey('verify', hookRefusal)).toBe('invalidCode');
    expect(authErrorKey('load', hookRefusal)).toBe('unknown');
    expect(authErrorKey('load', { code: 'P0001', message: 'boom' }, 400)).toBe(
      'unknown',
    );
    expect(authErrorKey('send', 'not an error')).toBe('unknown');
    expect(authErrorKey('send', null)).toBe('unknown');
  });
});
