/**
 * The owner's team calls (S6). They take the client as an argument and import
 * nothing from React Native, so Bun tests and scripts/team.harness.ts run the
 * same functions. RLS decides who may do each one; the app never sends a
 * column the grants refuse: an insert sends company_id, phone_e164,
 * display_name and role, an update sends status only.
 */
import { z } from 'zod';

import type { AppSupabaseClient } from '@/shared/supabase/types';

import {
  describeTeamFailure,
  teamErrorKey,
  type TeamErrorKey,
  type TeamFailureReport,
  type TeamStep,
} from '../logic/team-error';
import {
  INVITATION_COLUMNS,
  MEMBER_COLUMNS,
  parseInvitationRow,
  parseInvitationRows,
  parseMemberRows,
  type TeamInvitation,
  type TeamMember,
} from '../logic/team-rows';

export type TeamFailure = {
  ok: false;
  error: TeamErrorKey;
  report?: TeamFailureReport;
};

interface Response {
  data: unknown;
  error: unknown;
  status: number;
}

const failure = (
  step: TeamStep,
  error: unknown,
  httpStatus?: number,
): TeamFailure => {
  const key = teamErrorKey(step, error, httpStatus);
  // An unexpected failure and a timeout are reported; the rest are expected.
  return key === 'unknown' || key === 'timeout'
    ? {
        ok: false,
        error: key,
        report: describeTeamFailure(step, error, httpStatus),
      }
    : { ok: false, error: key };
};

// A response with no error but rows the app cannot read.
const unreadable = (step: TeamStep, httpStatus: number): TeamFailure => ({
  ok: false,
  error: 'unknown',
  report: { step, status: httpStatus },
});

const run = async <T>(
  step: TeamStep,
  call: () => Promise<T | TeamFailure>,
): Promise<T | TeamFailure> => {
  try {
    return await call();
  } catch (error) {
    return failure(step, error);
  }
};

/** The company's active members and all its invitations, newest first. */
export const loadTeam = (
  client: AppSupabaseClient,
  companyId: string,
): Promise<
  | { ok: true; members: TeamMember[]; invitations: TeamInvitation[] }
  | TeamFailure
> =>
  run('load', async () => {
    const [membersResponse, invitationsResponse] = await Promise.all([
      client
        .from('memberships')
        .select(MEMBER_COLUMNS)
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('created_at'),
      client
        .from('invitations')
        .select(INVITATION_COLUMNS)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false }),
    ]);
    if (membersResponse.error) {
      return failure('load', membersResponse.error, membersResponse.status);
    }
    if (invitationsResponse.error) {
      return failure(
        'load',
        invitationsResponse.error,
        invitationsResponse.status,
      );
    }
    const members = parseMemberRows(membersResponse.data);
    if (!members) {
      return unreadable('load', membersResponse.status);
    }
    const invitations = parseInvitationRows(invitationsResponse.data);
    if (!invitations) {
      return unreadable('load', invitationsResponse.status);
    }
    return { ok: true, members, invitations };
  });

// The phones of the company's active members, as the lookup before an invite
// returns them.
const memberPhones = z.array(z.object({ phone_e164: z.string() }));

/**
 * Invites a seller. A phone that is already an active member of the company
 * is refused first; the database refuses it too (alreadyMember) when a claim
 * commits between this check and the insert. A phone with a pending
 * invitation is refused by the database (duplicatePending). The
 * phone travels only in the insert body, never in a request URL: Sentry's
 * breadcrumbs record URLs.
 */
export const invite = (
  client: AppSupabaseClient,
  input: { companyId: string; phoneE164: string; displayName: string },
): Promise<{ ok: true; invitation: TeamInvitation } | TeamFailure> =>
  run('invite', async () => {
    const lookup: Response = await client
      .from('memberships')
      .select('phone_e164')
      .eq('company_id', input.companyId)
      .eq('status', 'active');
    if (lookup.error) {
      return failure('invite', lookup.error, lookup.status);
    }
    const members = memberPhones.safeParse(lookup.data);
    if (!members.success) {
      return unreadable('invite', lookup.status);
    }
    if (members.data.some((member) => member.phone_e164 === input.phoneE164)) {
      return { ok: false, error: 'alreadyMember' };
    }
    const inserted: Response = await client
      .from('invitations')
      .insert({
        company_id: input.companyId,
        phone_e164: input.phoneE164,
        display_name: input.displayName,
        role: 'seller',
      })
      .select(INVITATION_COLUMNS)
      .single();
    if (inserted.error) {
      return failure('invite', inserted.error, inserted.status);
    }
    const invitation = parseInvitationRow(inserted.data);
    return invitation
      ? { ok: true, invitation }
      : unreadable('invite', inserted.status);
  });

// An update that RLS or the status filter skips changes no row and returns
// none: the row was accepted, revoked, expired or removed meanwhile, or the
// caller may not change it.
const updateStatus = async (
  step: 'revoke' | 'remove',
  call: () => PromiseLike<Response>,
): Promise<{ ok: true } | TeamFailure> =>
  run(step, async () => {
    const response = await call();
    if (response.error) {
      return failure(step, response.error, response.status);
    }
    if (!Array.isArray(response.data)) {
      return unreadable(step, response.status);
    }
    return response.data.length > 0
      ? { ok: true as const }
      : { ok: false as const, error: 'changed' as const };
  });

/** Revokes a pending invitation. Running it twice changes nothing the second time. */
export const revokeInvitation = (
  client: AppSupabaseClient,
  invitationId: string,
): Promise<{ ok: true } | TeamFailure> =>
  updateStatus('revoke', () =>
    client
      .from('invitations')
      .update({ status: 'revoked' })
      .eq('id', invitationId)
      .eq('status', 'pending')
      .select('id'),
  );

/**
 * Removes a seller: their membership turns `removed` and their next request
 * finds no company (S4). Running it twice changes nothing the second time.
 */
export const removeSeller = (
  client: AppSupabaseClient,
  membershipId: string,
): Promise<{ ok: true } | TeamFailure> =>
  updateStatus('remove', () =>
    client
      .from('memberships')
      .update({ status: 'removed' })
      .eq('id', membershipId)
      .eq('status', 'active')
      .select('id'),
  );
