import type { AuthErrorKey } from './auth-error';
import type { FailureReport } from './failure-report';
import type { Membership } from './membership';

export interface Member extends Membership {
  companyName: string;
}

/** The membership of a signed-in user, after claim_invitation() and the company read. */
export type MemberResult =
  | { kind: 'member'; member: Member }
  | { kind: 'no-membership' }
  | { kind: 'failed'; error: AuthErrorKey; report?: FailureReport };

/**
 * What the session provider holds. `userId` is undefined until Auth reports
 * the stored session and null without one. `generation` counts sessions: it
 * changes on every sign-in and sign-out, so a result resolved for an earlier
 * session, even of the same user, is never shown. `attempt` counts retries.
 */
export interface SessionModel {
  userId: string | null | undefined;
  generation: number;
  attempt: number;
  resolved: MemberResult | null;
}

export type SessionEvent =
  | { type: 'session'; userId: string | null }
  | {
      type: 'resolved';
      generation: number;
      attempt: number;
      result: MemberResult;
    }
  | { type: 'retry' };

export const initialSession: SessionModel = {
  userId: undefined,
  generation: 0,
  attempt: 0,
  resolved: null,
};

export const sessionReducer = (
  model: SessionModel,
  event: SessionEvent,
): SessionModel => {
  switch (event.type) {
    case 'session':
      // A token refresh reports the same user: nothing changes.
      return event.userId === model.userId
        ? model
        : {
            userId: event.userId,
            generation: model.generation + 1,
            attempt: 0,
            resolved: null,
          };
    case 'resolved':
      return event.generation === model.generation &&
        event.attempt === model.attempt
        ? { ...model, resolved: event.result }
        : model;
    default:
      return { ...model, attempt: model.attempt + 1, resolved: null };
  }
};

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'checking' }
  | { status: 'member'; member: Member }
  | { status: 'no-membership' }
  | { status: 'failed'; error: AuthErrorKey };

/** The state the app gates on. */
export const sessionState = ({
  userId,
  resolved,
}: SessionModel): SessionState => {
  if (userId === undefined) {
    return { status: 'loading' };
  }
  if (userId === null) {
    return { status: 'signed-out' };
  }
  if (!resolved) {
    return { status: 'checking' };
  }
  switch (resolved.kind) {
    case 'member':
      return { status: 'member', member: resolved.member };
    case 'no-membership':
      return { status: 'no-membership' };
    default:
      return { status: 'failed', error: resolved.error };
  }
};
