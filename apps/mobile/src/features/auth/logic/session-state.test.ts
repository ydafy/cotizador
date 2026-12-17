import { describe, expect, test } from 'bun:test';

import { sessionState, type MemberResult } from './session-state';

const member = {
  id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  companyId: '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a',
  userId: 'user-1',
  role: 'owner' as const,
  displayName: 'Ana Pérez',
  companyName: 'Concretos del Norte',
};
const resolved = (userId: string, attempt: number, result: MemberResult) => ({
  userId,
  attempt,
  result,
});

describe('sessionState', () => {
  test('is loading until Auth reports the stored session', () => {
    expect(sessionState(undefined, 0, null)).toEqual({ status: 'loading' });
  });

  test('is signed out without a session, whatever was resolved before', () => {
    expect(sessionState(null, 0, null)).toEqual({ status: 'signed-out' });
    expect(
      sessionState(null, 0, resolved('user-1', 0, { kind: 'member', member })),
    ).toEqual({ status: 'signed-out' });
  });

  test('is checking while the membership of this user and attempt is unresolved', () => {
    expect(sessionState('user-1', 0, null)).toEqual({ status: 'checking' });
    // Another user's result, or the previous attempt's, does not count.
    expect(
      sessionState(
        'user-2',
        0,
        resolved('user-1', 0, { kind: 'member', member }),
      ),
    ).toEqual({ status: 'checking' });
    expect(
      sessionState(
        'user-1',
        1,
        resolved('user-1', 0, { kind: 'failed', error: 'network' }),
      ),
    ).toEqual({ status: 'checking' });
  });

  test('maps the resolved membership', () => {
    expect(
      sessionState(
        'user-1',
        0,
        resolved('user-1', 0, { kind: 'member', member }),
      ),
    ).toEqual({ status: 'member', member });
    expect(
      sessionState(
        'user-1',
        0,
        resolved('user-1', 0, { kind: 'no-membership' }),
      ),
    ).toEqual({ status: 'no-membership' });
    expect(
      sessionState(
        'user-1',
        2,
        resolved('user-1', 2, { kind: 'failed', error: 'network' }),
      ),
    ).toEqual({ status: 'failed', error: 'network' });
  });
});
