import { describe, expect, test } from 'bun:test';

import {
  initialSession,
  sessionReducer,
  type MemberResult,
} from '@cotizador/auth/session-state';

import { waitsForNetwork } from './auto-retry';

const member: MemberResult = {
  kind: 'member',
  member: {
    id: 'membership',
    companyId: 'company',
    userId: 'user',
    role: 'seller',
    displayName: 'Vendedor',
    companyName: 'Concretos de Prueba',
  },
};

describe('waitsForNetwork', () => {
  test('a first check that found no network or timed out tries again by itself', () => {
    expect(waitsForNetwork({ kind: 'failed', error: 'network' })).toBe(true);
    expect(waitsForNetwork({ kind: 'failed', error: 'timeout' })).toBe(true);
  });

  test('any other failure waits for the user', () => {
    expect(waitsForNetwork({ kind: 'failed', error: 'unknown' })).toBe(false);
  });

  test('nothing repeats before an answer or after a good one', () => {
    for (const resolved of [null, member, { kind: 'no-membership' } as const]) {
      expect(waitsForNetwork(resolved)).toBe(false);
    }
  });

  // The provider schedules the next check when `resolved` changes. A running
  // check must not change it, or a check slower than the pause never finishes.
  test('starting a check keeps the last answer, and a new failure replaces it', () => {
    const timedOut = { kind: 'failed', error: 'timeout' } as const;
    const signedIn = sessionReducer(initialSession, {
      type: 'session',
      userId: 'user',
    });
    const failed = sessionReducer(signedIn, {
      type: 'resolved',
      generation: signedIn.generation,
      attempt: signedIn.attempt,
      result: timedOut,
    });
    const checking = sessionReducer(failed, { type: 'recheck' });
    expect(checking.resolved).toBe(failed.resolved);

    const again = sessionReducer(checking, {
      type: 'resolved',
      generation: checking.generation,
      attempt: checking.attempt,
      result: { ...timedOut },
    });
    expect(again.resolved).not.toBe(failed.resolved);
  });
});
