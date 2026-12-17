import { z } from 'zod';

import { isRequestTimeout } from '@/shared/supabase/request-timeout';

/** The user message for a failed team action; each one is a key under team.errors in es-MX. */
export type TeamErrorKey =
  | 'duplicatePending'
  | 'alreadyMember'
  | 'notAllowed'
  | 'changed'
  | 'network'
  | 'timeout'
  | 'unknown';

/** Listing the team, inviting, revoking an invitation, or removing a seller. */
export type TeamStep = 'load' | 'invite' | 'revoke' | 'remove';

/** What the app reports to Sentry about an unexpected team failure. */
export interface TeamFailureReport {
  step: TeamStep;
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

// Postgres refusals: unique_violation and insufficient_privilege (an RLS
// policy or a missing grant).
const UNIQUE_VIOLATION = '23505';
const INSUFFICIENT_PRIVILEGE = '42501';
// A refusal the database raises: invitations_check_target refuses an invitation
// for a phone that is already an active member of the company
// (supabase/schemas/10_companies.sql).
const RAISED = 'P0001';
const ALREADY_A_MEMBER = 'already_a_member';

/**
 * Maps a Supabase error to a user message. Inviting a phone that already has
 * a pending invitation in the company hits the one-pending index. A status of
 * 0 is a request with no answer: `timeout` when the app gave up waiting (it
 * may have reached the server), `network` when the connection failed.
 */
export const teamErrorKey = (
  step: TeamStep,
  error: unknown,
  httpStatus?: number,
): TeamErrorKey => {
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
  if (step === 'invite' && code === UNIQUE_VIOLATION) {
    return 'duplicatePending';
  }
  if (step === 'invite' && code === RAISED && message === ALREADY_A_MEMBER) {
    return 'alreadyMember';
  }
  if (code === INSUFFICIENT_PRIVILEGE) {
    return 'notAllowed';
  }
  return 'unknown';
};

/**
 * The safe parts of a failure: the step, the HTTP status and the error code.
 * The message and details are dropped, because a constraint error repeats the
 * phone number it refused.
 */
export const describeTeamFailure = (
  step: TeamStep,
  error: unknown,
  httpStatus?: number,
): TeamFailureReport => {
  const parsed = errorShape.safeParse(error);
  const code = parsed.success ? parsed.data.code : undefined;
  return {
    step,
    ...(httpStatus !== undefined ? { status: httpStatus } : {}),
    ...(code ? { code } : {}),
  };
};
