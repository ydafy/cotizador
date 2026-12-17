/**
 * The sign-in calls. They take the client as an argument and import nothing
 * from React Native, so scripts/sign-in.harness.ts runs the same functions
 * against the local stack.
 */
import type { AppSupabaseClient } from '@/shared/supabase/types';

import {
  authErrorKey,
  type AuthErrorKey,
  type AuthStep,
} from '../logic/auth-error';
import { parseClaimResponse, parseCompanyResponse } from '../logic/membership';
import type { SendChannel } from '../logic/send-channel';
import type { MemberResult } from '../logic/session-state';

export type StepResult = { ok: true } | { ok: false; error: AuthErrorKey };

const step = async (
  name: AuthStep,
  call: () => Promise<{ error: unknown }>,
): Promise<StepResult> => {
  try {
    const { error } = await call();
    return error
      ? { ok: false, error: authErrorKey(name, error) }
      : { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorKey(name, error) };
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

/** Checks the code. On success the client stores the session and Auth reports SIGNED_IN. */
export const verifyCode = (
  client: AppSupabaseClient,
  phone: string,
  token: string,
): Promise<StepResult> =>
  step('verify', () => client.auth.verifyOtp({ phone, token, type: 'sms' }));

/**
 * The signed-in user's membership: claim_invitation() returns the active one,
 * or turns a pending invitation into it, then the company name is read.
 */
export const resolveMember = async (
  client: AppSupabaseClient,
): Promise<MemberResult> => {
  try {
    const claim = parseClaimResponse(await client.rpc('claim_invitation'));
    if (claim.kind === 'no-invitation') {
      return { kind: 'no-membership' };
    }
    if (claim.kind === 'failed') {
      return claim;
    }
    const company = parseCompanyResponse(
      await client
        .from('companies')
        .select('name')
        .eq('id', claim.membership.companyId)
        .single(),
    );
    if (!company.ok) {
      return { kind: 'failed', error: company.error };
    }
    return {
      kind: 'member',
      member: { ...claim.membership, companyName: company.name },
    };
  } catch (error) {
    return { kind: 'failed', error: authErrorKey('load', error) };
  }
};

/** Signs out on this device only; other devices keep their sessions. */
export const signOut = (client: AppSupabaseClient): Promise<StepResult> =>
  step('load', () => client.auth.signOut({ scope: 'local' }));
