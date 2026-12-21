import { describe, expect, test } from 'bun:test';

import { parseCode, RESEND_SECONDS, secondsUntilResend } from './otp-code';

describe('parseCode', () => {
  test('accepts six digits, ignoring spaces', () => {
    expect(parseCode('111111')).toBe('111111');
    expect(parseCode(' 123 456 ')).toBe('123456');
  });

  test('refuses anything else', () => {
    for (const input of ['', '12345', '1234567', '12a456', '12-456']) {
      expect(parseCode(input)).toBeNull();
    }
  });
});

describe('secondsUntilResend', () => {
  const sentAt = 1_000_000;

  test('waits 60 seconds after a send', () => {
    expect(RESEND_SECONDS).toBe(60);
    expect(secondsUntilResend(sentAt, sentAt)).toBe(60);
    expect(secondsUntilResend(sentAt, sentAt + 500)).toBe(60);
    expect(secondsUntilResend(sentAt, sentAt + 1_000)).toBe(59);
    expect(secondsUntilResend(sentAt, sentAt + 59_999)).toBe(1);
  });

  test('is zero from 60 seconds on', () => {
    expect(secondsUntilResend(sentAt, sentAt + 60_000)).toBe(0);
    expect(secondsUntilResend(sentAt, sentAt + 600_000)).toBe(0);
  });
});
