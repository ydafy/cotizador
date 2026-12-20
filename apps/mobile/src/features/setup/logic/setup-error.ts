import { z } from 'zod';

import { isRequestTimeout } from '@/shared/supabase/request-timeout';

/** The user message for a failed setup read; each one is a key under setup.errors in es-MX. */
export type SetupErrorKey = 'notAllowed' | 'network' | 'timeout' | 'unknown';

/** What the app reports to Sentry about an unexpected setup failure. */
export interface SetupFailureReport {
  step: 'load';
  status?: number;
  code?: string;
}

// PostgrestError has code and message, with the HTTP status on the response;
// a thrown fetch error has a name and a message.
const errorShape = z.object({
  name: z.string().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
});

// insufficient_privilege: an RLS policy or a missing grant.
const INSUFFICIENT_PRIVILEGE = '42501';

/**
 * Maps a Supabase error to a user message. A status of 0 is a request with
 * no answer: `timeout` when the app gave up waiting, `network` when the
 * connection failed.
 */
export const setupErrorKey = (
  error: unknown,
  httpStatus?: number,
): SetupErrorKey => {
  const parsed = errorShape.safeParse(error);
  if (!parsed.success) {
    return 'unknown';
  }
  const { name, code, message } = parsed.data;
  if (httpStatus === 0 && isRequestTimeout(message)) {
    return 'timeout';
  }
  if (
    httpStatus === 0 ||
    (name === 'TypeError' && message === 'Network request failed')
  ) {
    return 'network';
  }
  if (code === INSUFFICIENT_PRIVILEGE) {
    return 'notAllowed';
  }
  return 'unknown';
};

/**
 * The safe parts of a failure: the HTTP status and the error code. The
 * message is dropped, because it may repeat a material's name.
 */
export const describeSetupFailure = (
  error: unknown,
  httpStatus?: number,
): SetupFailureReport => {
  const parsed = errorShape.safeParse(error);
  const code = parsed.success ? parsed.data.code : undefined;
  return {
    step: 'load',
    ...(httpStatus !== undefined ? { status: httpStatus } : {}),
    ...(code ? { code } : {}),
  };
};
