import { describe, expect, test } from 'bun:test';

import type { Member, SessionState } from '@cotizador/auth/session-state';

import {
  appRouteRedirect,
  ownerGate,
  signInRouteRedirect,
  type OwnerGate,
} from './owner-gate';

const member = (role: Member['role']): Member => ({
  id: '00000000-0000-4000-8000-000000000001',
  companyId: '00000000-0000-4000-8000-000000000002',
  userId: '00000000-0000-4000-8000-000000000003',
  role,
  displayName: 'Laura Méndez',
  companyName: 'Concretos del Bajío',
});

const cases: [string, SessionState, OwnerGate][] = [
  ['the stored session is still being read', { status: 'loading' }, 'wait'],
  ['the membership is being checked', { status: 'checking' }, 'wait'],
  ['nobody is signed in', { status: 'signed-out' }, 'sign-in'],
  [
    'an owner is signed in',
    { status: 'member', member: member('owner') },
    'owner',
  ],
  [
    'a seller is signed in',
    { status: 'member', member: member('seller') },
    'seller',
  ],
  ['the user has no membership', { status: 'no-membership' }, 'no-access'],
  [
    'the membership could not be read',
    { status: 'failed', error: 'network' },
    'check-failed',
  ],
];

describe('ownerGate', () => {
  test.each(cases)('when %s', (_label, state, gate) => {
    expect(ownerGate(state)).toBe(gate);
  });
});

describe('appRouteRedirect', () => {
  test('lets only an owner, or a session still being checked, into the panel', () => {
    const outcome = Object.fromEntries(
      cases.map(([, state]) => [
        ownerGate(state),
        appRouteRedirect(ownerGate(state)),
      ]),
    );
    expect(outcome).toEqual({
      wait: null,
      'sign-in': '/entrar',
      owner: null,
      seller: '/entrar',
      'no-access': '/entrar',
      'check-failed': '/entrar',
    });
  });
});

describe('signInRouteRedirect', () => {
  test('sends only a signed-in owner from /entrar to Inicio', () => {
    const outcome = Object.fromEntries(
      cases.map(([, state]) => [
        ownerGate(state),
        signInRouteRedirect(ownerGate(state)),
      ]),
    );
    expect(outcome).toEqual({
      wait: null,
      'sign-in': null,
      owner: '/',
      seller: null,
      'no-access': null,
      'check-failed': null,
    });
  });
});
