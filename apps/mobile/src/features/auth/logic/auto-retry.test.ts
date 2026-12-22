import { describe, expect, test } from 'bun:test';

import type { SessionState } from '@cotizador/auth/session-state';

import { waitsForNetwork } from './auto-retry';

const member: SessionState = {
  status: 'member',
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
    expect(waitsForNetwork({ status: 'failed', error: 'network' })).toBe(true);
    expect(waitsForNetwork({ status: 'failed', error: 'timeout' })).toBe(true);
  });

  test('any other failure waits for the user', () => {
    expect(waitsForNetwork({ status: 'failed', error: 'unknown' })).toBe(false);
  });

  test('nothing repeats once there is an answer, or before one', () => {
    const states: SessionState[] = [
      member,
      { status: 'loading' },
      { status: 'checking' },
      { status: 'signed-out' },
      { status: 'no-membership' },
    ];
    for (const state of states) {
      expect(waitsForNetwork(state)).toBe(false);
    }
  });
});
