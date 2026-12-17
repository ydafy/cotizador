import type { CompanyRole, InvitationStatus } from '@/shared/supabase/types';

/** How the team screen shows an invitation. */
export type InvitationDisplayStatus = InvitationStatus;

interface InvitationState {
  status: InvitationStatus;
  role: CompanyRole;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Who reaches the team screen: owners only. */
export const canManageTeam = (role: CompanyRole): boolean => role === 'owner';

/**
 * A pending invitation past expires_at stays `pending` in the database until
 * a new one for the same phone arrives (L10), and nobody can claim it, so the
 * screen shows it as expired.
 */
export const invitationDisplayStatus = (
  { status, expiresAt }: Pick<InvitationState, 'status' | 'expiresAt'>,
  now: number,
): InvitationDisplayStatus =>
  status === 'pending' && expiresAt <= now ? 'expired' : status;

/** What the revoke policy allows: a pending, unexpired seller invitation. */
export const canRevoke = (invitation: InvitationState, now: number): boolean =>
  invitation.role === 'seller' &&
  invitationDisplayStatus(invitation, now) === 'pending';

/** Telling someone about an invitation makes sense while they can still claim it. */
export const canNotify = (invitation: InvitationState, now: number): boolean =>
  invitationDisplayStatus(invitation, now) === 'pending';

/** Started days until an invitation expires, 0 once it has. */
export const daysUntilExpiry = (expiresAt: number, now: number): number =>
  Math.max(0, Math.ceil((expiresAt - now) / DAY_MS));

/**
 * What the remove policy allows: another member who is a seller. An owner is
 * never removed from the app, so an owner never removes themselves (S6).
 */
export const canRemove = (
  member: { role: CompanyRole; userId: string },
  currentUserId: string,
): boolean => member.role === 'seller' && member.userId !== currentUserId;
