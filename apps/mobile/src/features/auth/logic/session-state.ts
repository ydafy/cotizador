import type { AuthErrorKey } from './auth-error';
import type { Membership } from './membership';

export interface Member extends Membership {
  companyName: string;
}

/** The membership of a signed-in user, after claim_invitation() and the company read. */
export type MemberResult =
  | { kind: 'member'; member: Member }
  | { kind: 'no-membership' }
  | { kind: 'failed'; error: AuthErrorKey };

/** A membership result and the user and attempt it was resolved for. */
export interface ResolvedMember {
  userId: string;
  attempt: number;
  result: MemberResult;
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'checking' }
  | { status: 'member'; member: Member }
  | { status: 'no-membership' }
  | { status: 'failed'; error: AuthErrorKey };

/**
 * The state the app gates on. `userId` is undefined until Auth reports the
 * stored session and null without one. A resolved membership counts only for
 * the same user and attempt, so a retry or another account never shows a stale
 * result.
 */
export const sessionState = (
  userId: string | null | undefined,
  attempt: number,
  resolved: ResolvedMember | null,
): SessionState => {
  if (userId === undefined) {
    return { status: 'loading' };
  }
  if (userId === null) {
    return { status: 'signed-out' };
  }
  if (resolved?.userId !== userId || resolved.attempt !== attempt) {
    return { status: 'checking' };
  }
  const { result } = resolved;
  switch (result.kind) {
    case 'member':
      return { status: 'member', member: result.member };
    case 'no-membership':
      return { status: 'no-membership' };
    default:
      return { status: 'failed', error: result.error };
  }
};
