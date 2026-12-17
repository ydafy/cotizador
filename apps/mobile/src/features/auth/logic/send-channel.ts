import { z } from 'zod';

import type { AppEnv } from '@/shared/env';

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
