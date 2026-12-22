import { z } from 'zod';

import { isRequestTimeout } from './request-timeout';

/** The user message for a failed step; each one is a key under auth.errors in es-MX. */
export type AuthErrorKey =
  | 'notInvited'
  | 'invalidCode'
  | 'rateLimited'
  | 'network'
  | 'timeout'
  | 'unknown';

/**
 * Asking for a code, checking it, loading the membership after sign-in,
 * refreshing the stored session, or signing out.
 */
export type AuthStep = 'send' | 'verify' | 'load' | 'refresh' | 'signOut';

const RATE_LIMIT_CODES = new Set([
  'over_sms_send_rate_limit',
  'over_request_rate_limit',
]);

// What supabase-js reports: AuthError has name, status and code; PostgrestError
// has code and message, with the HTTP status on the response.
const errorShape = z.object({
  name: z.string().optional(),
  status: z.number().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
});

/**
 * Maps a Supabase error to a user message. When asking for a code, a 403 is
 * the Before User Created hook refusing a number without an invitation (S3);
 * when checking it, a 403 is a wrong or expired code. A status of 0 is a
 * request with no answer: `timeout` when the app gave up waiting (it may have
 * reached the server), `network` when the connection failed.
 */
export const authErrorKey = (
  step: AuthStep,
  error: unknown,
  httpStatus?: number,
): AuthErrorKey => {
  const parsed = errorShape.safeParse(error);
  if (!parsed.success) {
    return 'unknown';
  }
  const { name, code, message } = parsed.data;
  const status = parsed.data.status ?? httpStatus;
  if (status === 0 && isRequestTimeout(message)) {
    return 'timeout';
  }
  if (
    status === 0 ||
    (name === 'TypeError' && message === 'Network request failed')
  ) {
    return 'network';
  }
  if (status === 429 || (code !== undefined && RATE_LIMIT_CODES.has(code))) {
    return 'rateLimited';
  }
  if (step === 'send' && status === 403) {
    return 'notInvited';
  }
  if (step === 'verify' && (status === 403 || code === 'otp_expired')) {
    return 'invalidCode';
  }
  return 'unknown';
};
