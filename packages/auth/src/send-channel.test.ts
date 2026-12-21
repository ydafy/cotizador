import { describe, expect, test } from 'bun:test';

import {
  fallsBackToSms,
  initialChannel,
  mayHaveSent,
  parseSendChannel,
} from './send-channel';

describe('initialChannel', () => {
  test('staging and production send by WhatsApp first', () => {
    expect(initialChannel('staging')).toBe('whatsapp');
    expect(initialChannel('production')).toBe('whatsapp');
  });

  // The local stack has no provider, and Auth refuses the whatsapp channel
  // without Twilio (400 validation_failed), so local sends by SMS.
  test('the local stack sends by SMS', () => {
    expect(initialChannel('local')).toBe('sms');
  });
});

describe('parseSendChannel', () => {
  test('reads a channel from a route parameter', () => {
    expect(parseSendChannel('whatsapp')).toBe('whatsapp');
    expect(parseSendChannel('sms')).toBe('sms');
  });

  test('is null for anything else', () => {
    for (const value of [undefined, '', 'SMS', 'email', ['sms']]) {
      expect(parseSendChannel(value)).toBeNull();
    }
  });
});

describe('mayHaveSent', () => {
  // The app gave up waiting, but Auth may have sent the code: the resend wait
  // starts from that attempt.
  test('a send that timed out may have gone out', () => {
    expect(mayHaveSent('timeout')).toBe(true);
  });

  test('a send Auth answered, or that never connected, did not', () => {
    for (const error of [
      'network',
      'unknown',
      'rateLimited',
      'notInvited',
      'invalidCode',
    ] as const) {
      expect(mayHaveSent(error)).toBe(false);
    }
  });
});

describe('fallsBackToSms', () => {
  test('a WhatsApp send that Auth answered with a failure is retried by SMS', () => {
    expect(fallsBackToSms('whatsapp', 'unknown')).toBe(true);
  });

  // No answer means the code may have gone out: the code screen offers SMS
  // after 60 s instead.
  test('not when the WhatsApp send got no answer', () => {
    expect(fallsBackToSms('whatsapp', 'network')).toBe(false);
  });

  test('not when the number is refused or rate limited, or the send was SMS', () => {
    expect(fallsBackToSms('whatsapp', 'notInvited')).toBe(false);
    expect(fallsBackToSms('whatsapp', 'rateLimited')).toBe(false);
    expect(fallsBackToSms('sms', 'unknown')).toBe(false);
  });
});
