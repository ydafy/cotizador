import { z } from 'zod';

import type { AppEnv } from '@/shared/env';

import type { AuthErrorKey } from './auth-error';

const sendChannel = z.enum(['whatsapp', 'sms']);

export type SendChannel = z.infer<typeof sendChannel>;

/**
 * The channel of the first code (S2: WhatsApp first, SMS as the fallback).
 * Auth accepts the whatsapp channel only with Twilio as the provider, and the
 * local stack has none, so local sends by SMS to its fixed test numbers.
 */
const FIRST_CHANNEL: Record<AppEnv, SendChannel> = {
  local: 'sms',
  staging: 'whatsapp',
  production: 'whatsapp',
};

export const initialChannel = (appEnv: AppEnv): SendChannel =>
  FIRST_CHANNEL[appEnv];

/** The channel in a route parameter, or null when it is not one. */
export const parseSendChannel = (value: unknown): SendChannel | null => {
  const parsed = sendChannel.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/**
 * Whether a failed send may still have delivered its code: the app stopped
 * waiting for Auth's answer, so Auth may have sent it. The resend wait then
 * starts from that attempt, on its channel.
 */
export const mayHaveSent = (error: AuthErrorKey): boolean =>
  error === 'timeout';

/**
 * Whether a failed first send is retried once by SMS (S2): only when Auth
 * answered that WhatsApp failed. A refused number and a rate limit would fail
 * by SMS too, and a send with no answer may have gone out, so the code screen
 * offers SMS after 60 s instead.
 */
export const fallsBackToSms = (
  channel: SendChannel,
  error: AuthErrorKey,
): boolean => channel === 'whatsapp' && error === 'unknown';
