/**
 * The sign-in calls. They take the client as an argument and import nothing
 * from React Native, so Bun tests and scripts/sign-in.harness.ts run the same
 * functions. A failure the app does not expect carries a report without
 * personal data, for reportAuthFailure().
 */
import type { AppSupabaseClient } from '@/shared/supabase/types';

import {
  authErrorKey,
  type AuthErrorKey,
  type AuthStep,
} from '../logic/auth-error';
import { describeFailure, type FailureReport } from '../logic/failure-report';
import { parseClaimResponse, parseCompanyResponse } from '../logic/membership';
import { fallsBackToSms, type SendChannel } from '../logic/send-channel';
import type { MemberResult } from '../logic/session-state';

export type Failure = {
  ok: false;
  error: AuthErrorKey;
  report?: FailureReport;
};
export type StepResult = { ok: true } | Failure;

const failure = (
  step: AuthStep,
  error: unknown,
  httpStatus?: number,
): Failure => {
  const key = authErrorKey(step, error, httpStatus);
  return key === 'unknown'
    ? {
        ok: false,
        error: key,
        report: describeFailure(step, error, httpStatus),
      }
    : { ok: false, error: key };
};

const step = async (
  name: AuthStep,
  call: () => Promise<{ error: unknown }>,
): Promise<StepResult> => {
  try {
    const { error } = await call();
    return error ? failure(name, error) : { ok: true };
  } catch (error) {
    return failure(name, error);
  }
};

/** Asks Auth to send a code. A number without an invitation is refused (S3). */
export const sendCode = (
  client: AppSupabaseClient,
  phone: string,
  channel: SendChannel,
): Promise<StepResult> =>
  step('send', () =>
    client.auth.signInWithOtp({ phone, options: { channel } }),
  );

/**
 * Sends the first code and returns the channel the code screen shows. When
 * Auth answers that WhatsApp failed, it sends once by SMS instead (S2). When
 * WhatsApp got no answer, the code may have gone out, and when the SMS
 * fallback is rate limited, another code must wait: both go on by WhatsApp,
 * where the code screen offers SMS after 60 s.
 */
export const sendFirstCode = async (
  client: AppSupabaseClient,
  phone: string,
  channel: SendChannel,
): Promise<{ ok: true; channel: SendChannel } | Failure> => {
  const first = await sendCode(client, phone, channel);
  if (first.ok || (channel === 'whatsapp' && first.error === 'network')) {
    return { ok: true, channel };
  }
  if (!fallsBackToSms(channel, first.error)) {
    return first;
  }
  const sms = await sendCode(client, phone, 'sms');
  if (sms.ok) {
    return { ok: true, channel: 'sms' };
  }
  return sms.error === 'rateLimited' ? { ok: true, channel } : sms;
};

/** Checks the code. On success the client stores the session and Auth reports SIGNED_IN. */
export const verifyCode = (
  client: AppSupabaseClient,
  phone: string,
  token: string,
): Promise<StepResult> =>
  step('verify', () => client.auth.verifyOtp({ phone, token, type: 'sms' }));

const unexpectedRow = { message: 'unexpected response row' };

/**
 * The signed-in user's membership: claim_invitation() returns the active one,
 * or turns a pending invitation into it, then the company name is read.
 */
export const resolveMember = async (
  client: AppSupabaseClient,
): Promise<MemberResult> => {
  try {
    const claimResponse = await client.rpc('claim_invitation');
    const claim = parseClaimResponse(claimResponse);
    if (claim.kind === 'no-invitation') {
      return { kind: 'no-membership' };
    }
    if (claim.kind === 'failed') {
      const { error, report } = failure(
        'load',
        claimResponse.error ?? unexpectedRow,
        claimResponse.status,
      );
      return claim.error === 'unknown'
        ? { kind: 'failed', error, report }
        : { kind: 'failed', error: claim.error };
    }
    const companyResponse = await client
      .from('companies')
      .select('name')
      .eq('id', claim.membership.companyId)
      .single();
    const company = parseCompanyResponse(companyResponse);
    if (!company.ok) {
      return company.error === 'unknown'
        ? {
            kind: 'failed',
            error: 'unknown',
            report: describeFailure(
              'load',
              companyResponse.error ?? unexpectedRow,
              companyResponse.status,
            ),
          }
        : { kind: 'failed', error: company.error };
    }
    return {
      kind: 'member',
      member: { ...claim.membership, companyName: company.name },
    };
  } catch (error) {
    const { error: key, report } = failure('load', error);
    return report
      ? { kind: 'failed', error: key, report }
      : { kind: 'failed', error: key };
  }
};

/**
 * Signs out on this device only; other devices keep their sessions. With the
 * `local` scope supabase-js removes this device's session before it asks the
 * server to revoke the refresh token, so a failed request (offline) still
 * leaves the device signed out. Fails only if a session is still stored.
 */
export const signOut = async (
  client: AppSupabaseClient,
): Promise<StepResult> => {
  const result = await step('signOut', () =>
    client.auth.signOut({ scope: 'local' }),
  );
  const { data } = await client.auth.getSession();
  if (!data.session) {
    return { ok: true };
  }
  return result.ok
    ? failure('signOut', { message: 'session still stored' })
    : result;
};
