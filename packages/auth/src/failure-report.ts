import { z } from 'zod';

import type { AuthStep } from './auth-error';

/** What the app reports to Sentry about an unexpected sign-in failure. */
export interface FailureReport {
  step: AuthStep;
  name?: string;
  status?: number;
  code?: string;
  message?: string;
}

const errorShape = z.object({
  name: z.string().optional(),
  status: z.number().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
});

const MAX_MESSAGE = 200;

// URLs, phone numbers in any grouping, JWTs, and long opaque strings (refresh tokens,
// keys) never leave the device.
const redact = (text: string): string =>
  text
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/eyJ[\w-]*\.[\w-]*\.[\w-]*/g, '[token]')
    .replace(/[A-Za-z0-9_-]{24,}/g, '[token]')
    .replace(/\+?\d[\d\s().-]{2,}\d/g, '[number]')
    .slice(0, MAX_MESSAGE);

/**
 * The safe parts of a failure: the step, the error's name, HTTP status and
 * code, and its message with every URL, phone number and token removed.
 */
export const describeFailure = (
  step: AuthStep,
  error: unknown,
  httpStatus?: number,
): FailureReport => {
  const parsed = errorShape.safeParse(error);
  if (!parsed.success) {
    return { step };
  }
  const { name, code, message } = parsed.data;
  const status = parsed.data.status ?? httpStatus;
  return {
    step,
    ...(name !== undefined && name !== 'Error' ? { name } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(code ? { code } : {}),
    ...(message ? { message: redact(message) } : {}),
  };
};

/**
 * Whether a failure is new, so checks that repeat one do not flood Sentry.
 * Null is a success: the same failure after it is new again.
 */
export const newFailures = () => {
  let last: string | null = null;
  return (failure: string | null): boolean => {
    const isNew = failure !== null && failure !== last;
    last = failure;
    return isNew;
  };
};

/** Sends only the first report it gets. */
export const reportOnce = (send: (report: FailureReport) => void) => {
  let sent = false;
  return (report: FailureReport): void => {
    if (!sent) {
      sent = true;
      send(report);
    }
  };
};
