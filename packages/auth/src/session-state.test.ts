import { describe, expect, test } from 'bun:test';

import {
  initialSession,
  sessionReducer,
  sessionState,
  type MemberResult,
  type SessionEvent,
  type SessionModel,
} from './session-state';

const member = {
  id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  companyId: '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a',
  userId: 'user-1',
  role: 'owner' as const,
  displayName: 'Ana Pérez',
  companyName: 'Concretos del Norte',
};

const run = (...events: SessionEvent[]): SessionModel =>
  events.reduce(sessionReducer, initialSession);

const signedIn = (userId: string | null): SessionEvent => ({
  type: 'session',
  userId,
});

// The result for the session and attempt the model is on right now.
const resolvedNow = (model: SessionModel, result: MemberResult) =>
  sessionReducer(model, {
    type: 'resolved',
    generation: model.generation,
    attempt: model.attempt,
    result,
  });

describe('sessionReducer and sessionState', () => {
  test('is loading until Auth reports the stored session', () => {
    expect(sessionState(initialSession)).toEqual({ status: 'loading' });
  });

  test('is signed out without a session', () => {
    expect(sessionState(run(signedIn(null)))).toEqual({
      status: 'signed-out',
    });
  });

  test('a signed-in user is checking until the membership is resolved', () => {
    const model = run(signedIn('user-1'));
    expect(sessionState(model)).toEqual({ status: 'checking' });
    expect(
      sessionState(resolvedNow(model, { kind: 'member', member })),
    ).toEqual({ status: 'member', member });
  });

  test('maps no membership and a failure', () => {
    const model = run(signedIn('user-1'));
    expect(sessionState(resolvedNow(model, { kind: 'no-membership' }))).toEqual(
      { status: 'no-membership' },
    );
    expect(
      sessionState(resolvedNow(model, { kind: 'failed', error: 'network' })),
    ).toEqual({ status: 'failed', error: 'network' });
  });

  test('a token refresh for the same user keeps the resolved membership', () => {
    const model = resolvedNow(run(signedIn('user-1')), {
      kind: 'member',
      member,
    });
    expect(sessionState(sessionReducer(model, signedIn('user-1')))).toEqual({
      status: 'member',
      member,
    });
  });

  test('the same user signing in again after sign-out is checked again', () => {
    const first = resolvedNow(run(signedIn('user-1')), {
      kind: 'member',
      member,
    });
    const out = sessionReducer(first, signedIn(null));
    expect(sessionState(out)).toEqual({ status: 'signed-out' });
    const again = sessionReducer(out, signedIn('user-1'));
    expect(sessionState(again)).toEqual({ status: 'checking' });
    expect(again.generation).not.toBe(first.generation);
  });

  test('a result for an earlier session or attempt is ignored', () => {
    const first = run(signedIn('user-1'));
    const again = run(signedIn('user-1'), signedIn(null), signedIn('user-1'));
    const stale = sessionReducer(again, {
      type: 'resolved',
      generation: first.generation,
      attempt: first.attempt,
      result: { kind: 'member', member },
    });
    expect(sessionState(stale)).toEqual({ status: 'checking' });

    const failed = resolvedNow(first, { kind: 'failed', error: 'network' });
    const retried = sessionReducer(failed, { type: 'retry' });
    expect(sessionState(retried)).toEqual({ status: 'checking' });
    const late = sessionReducer(retried, {
      type: 'resolved',
      generation: failed.generation,
      attempt: failed.attempt,
      result: { kind: 'member', member },
    });
    expect(sessionState(late)).toEqual({ status: 'checking' });
  });
});

const asMember = (): SessionModel =>
  resolvedNow(run(signedIn('user-1')), { kind: 'member', member });
const recheck = (model: SessionModel) =>
  sessionReducer(model, { type: 'recheck' });

describe('recheck', () => {
  test('starts a new attempt and keeps what is on screen', () => {
    const before = asMember();
    const model = recheck(before);
    expect(model.attempt).toBe(before.attempt + 1);
    expect(model.generation).toBe(before.generation);
    expect(sessionState(model)).toEqual({ status: 'member', member });
  });

  test('does nothing without a user or before the first answer', () => {
    const waiting = run(signedIn('user-1'));
    const retried = sessionReducer(asMember(), { type: 'retry' });
    for (const model of [
      initialSession,
      run(signedIn(null)),
      waiting,
      retried,
    ]) {
      expect(recheck(model)).toBe(model);
    }
  });

  test('a removed member loses access, and a changed role applies', () => {
    const model = recheck(asMember());
    expect(sessionState(resolvedNow(model, { kind: 'no-membership' }))).toEqual(
      { status: 'no-membership' },
    );
    const seller = { ...member, role: 'seller' as const };
    expect(
      sessionState(resolvedNow(model, { kind: 'member', member: seller })),
    ).toEqual({ status: 'member', member: seller });
  });

  test('equal values and a failed check change nothing on screen', () => {
    const model = recheck(asMember());
    // The same model, so React renders nothing.
    expect(resolvedNow(model, { kind: 'member', member: { ...member } })).toBe(
      model,
    );
    expect(resolvedNow(model, { kind: 'failed', error: 'network' })).toBe(
      model,
    );
  });

  test('a member found from the failed or no-access screen gets in', () => {
    for (const shown of [
      { kind: 'failed', error: 'network' },
      { kind: 'no-membership' },
    ] satisfies MemberResult[]) {
      const model = recheck(resolvedNow(run(signedIn('user-1')), shown));
      expect(
        sessionState(resolvedNow(model, { kind: 'member', member })),
      ).toEqual({ status: 'member', member });
    }
  });

  test('a failed check does not replace the no-access screen', () => {
    const model = recheck(
      resolvedNow(run(signedIn('user-1')), { kind: 'no-membership' }),
    );
    expect(
      sessionState(resolvedNow(model, { kind: 'failed', error: 'network' })),
    ).toEqual({ status: 'no-membership' });
  });

  test('a late answer from before the re-check is ignored', () => {
    const before = asMember();
    const model = recheck(before);
    expect(
      sessionReducer(model, {
        type: 'resolved',
        generation: before.generation,
        attempt: before.attempt,
        result: { kind: 'no-membership' },
      }),
    ).toBe(model);
  });
});
