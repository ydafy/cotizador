/**
 * The sign-in calls. They take the client as an argument and import nothing
 * from React Native, so Bun tests and apps/mobile/scripts/sign-in.harness.ts
 * run the same functions. A failure the app does not expect carries a report
 * without personal data, for reportAuthFailure().
 */
import { authErrorKey, type AuthErrorKey, type AuthStep } from './auth-error';
import { describeFailure, type FailureReport } from './failure-report';
import { parseClaimResponse, parseCompanyResponse } from './membership';
import { fallsBackToSms, mayHaveSent, type SendChannel } from './send-channel';
import type { MemberResult } from './session-state';
import type { AppSupabaseClient } from './types';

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
  // An unexpected failure and a timeout are reported; the rest are expected.
  return key === 'unknown' || key === 'timeout'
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
export const sendCode = async (
  client: AppSupabaseClient,
  phone: string,
  channel: SendChannel,
): Promise<StepResult> => {
  const result = await step('send', () =>
    client.auth.signInWithOtp({ phone, options: { channel } }),
  );
  return !result.ok && result.report
    ? { ...result, report: { ...result.report, channel } }
    : result;
};

/**
 * Sends the first code and returns the channel the code screen shows. When
 * Auth answers that WhatsApp failed, it sends once by SMS instead (S2). When
 * the WhatsApp request timed out, the code may have gone out, so it goes on by
 * WhatsApp, where the code screen offers SMS after 60 s. An SMS fallback that
 * timed out goes on by SMS for the same reason. A connection that failed before
 * any answer, and every other SMS failure, stay errors. The caller sends every
 * report to Sentry: once SMS was tried, `whatsappReport` describes the WhatsApp
 * failure and `report`, if any, the SMS one.
 */
export const sendFirstCode = async (
  client: AppSupabaseClient,
  phone: string,
  channel: SendChannel,
): Promise<
  ({ ok: true; channel: SendChannel; report?: FailureReport } | Failure) & {
    whatsappReport?: FailureReport;
  }
> => {
  const first = await sendCode(client, phone, channel);
  if (first.ok) {
    return { ok: true, channel };
  }
  if (channel === 'whatsapp' && mayHaveSent(first.error)) {
    return { ok: true, channel, report: first.report };
  }
  if (!fallsBackToSms(channel, first.error)) {
    return first;
  }
  const sms = await sendCode(client, phone, 'sms');
  const whatsappReport = first.report;
  if (sms.ok) {
    return { ok: true, channel: 'sms', whatsappReport };
  }
  return mayHaveSent(sms.error)
    ? { ok: true, channel: 'sms', whatsappReport, report: sms.report }
    : { ...sms, whatsappReport };
};

/** Checks the code. On success the client stores the session and Auth reports SIGNED_IN. */
export const verifyCode = (
  client: AppSupabaseClient,
  phone: string,
  token: string,
): Promise<StepResult> =>
  step('verify', () => client.auth.verifyOtp({ phone, token, type: 'sms' }));

const unexpectedRow = { message: 'unexpected response row' };

// A failed membership load, with a report under the same policy as every step.
const loadFailed = (error: unknown, httpStatus?: number): MemberResult => {
  const { error: key, report } = failure('load', error, httpStatus);
  return report
    ? { kind: 'failed', error: key, report }
    : { kind: 'failed', error: key };
};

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
      return loadFailed(
        claimResponse.error ?? unexpectedRow,
        claimResponse.status,
      );
    }
    const companyResponse = await client
      .from('companies')
      .select('name')
      .eq('id', claim.membership.companyId)
      .single();
    const company = parseCompanyResponse(companyResponse);
    if (!company.ok) {
      return loadFailed(
        companyResponse.error ?? unexpectedRow,
        companyResponse.status,
      );
    }
    return {
      kind: 'member',
      member: { ...claim.membership, companyName: company.name },
    };
  } catch (error) {
    return loadFailed(error);
  }
};

/**
 * Signs out on this device only; other devices keep their sessions. With the
 * `local` scope supabase-js removes this device's session before it asks the
 * server to revoke the refresh token, so a failed request (offline) still
 * leaves the device signed out. Fails if a session is still stored, or may
 * be: getSession() answers no session with an error when it could not refresh
 * an expired session that is still in storage.
 */
export const signOut = async (
  client: AppSupabaseClient,
): Promise<StepResult> => {
  const result = await step('signOut', () =>
    client.auth.signOut({ scope: 'local' }),
  );
  const { data, error } = await client.auth.getSession();
  if (error) {
    return result.ok ? failure('signOut', error) : result;
  }
  if (!data.session) {
    return { ok: true };
  }
  return result.ok
    ? failure('signOut', { message: 'session still stored' })
    : result;
};
