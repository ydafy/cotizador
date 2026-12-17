import { describe, expect, test } from 'bun:test';

import {
  fallsBackToSms,
  initialChannel,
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

describe('fallsBackToSms', () => {
  test('a failed WhatsApp send is retried by SMS', () => {
    for (const error of ['invalidCode', 'network', 'unknown'] as const) {
      expect(fallsBackToSms('whatsapp', error)).toBe(true);
    }
  });

  test('not when the number is refused or rate limited, or the send was SMS', () => {
    expect(fallsBackToSms('whatsapp', 'notInvited')).toBe(false);
    expect(fallsBackToSms('whatsapp', 'rateLimited')).toBe(false);
    expect(fallsBackToSms('sms', 'unknown')).toBe(false);
  });
});
