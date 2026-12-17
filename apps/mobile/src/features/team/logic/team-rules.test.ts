import { describe, expect, test } from 'bun:test';

import {
  canManageTeam,
  canNotify,
  canRemove,
  canRevoke,
  daysUntilExpiry,
  invitationDisplayStatus,
} from './team-rules';

const NOW = Date.parse('2026-12-16T18:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const invitation = (
  status: 'pending' | 'accepted' | 'revoked' | 'expired',
  expiresAt: number,
  role: 'owner' | 'seller' = 'seller',
) => ({ status, expiresAt, role });

describe('invitationDisplayStatus', () => {
  test('a pending invitation before expires_at is pending', () => {
    expect(invitationDisplayStatus(invitation('pending', NOW + 1), NOW)).toBe(
      'pending',
    );
  });

  test('a pending invitation at or past expires_at shows as expired', () => {
    expect(invitationDisplayStatus(invitation('pending', NOW), NOW)).toBe(
      'expired',
    );
    expect(invitationDisplayStatus(invitation('pending', NOW - DAY), NOW)).toBe(
      'expired',
    );
  });

  test('every other status shows as stored, whatever expires_at says', () => {
    for (const status of ['accepted', 'revoked', 'expired'] as const) {
      expect(invitationDisplayStatus(invitation(status, NOW + DAY), NOW)).toBe(
        status,
      );
      expect(invitationDisplayStatus(invitation(status, NOW - DAY), NOW)).toBe(
        status,
      );
    }
  });
});

describe('canRevoke', () => {
  test('only a pending, unexpired seller invitation', () => {
    expect(canRevoke(invitation('pending', NOW + 1), NOW)).toBe(true);
    expect(canRevoke(invitation('pending', NOW), NOW)).toBe(false);
    expect(canRevoke(invitation('pending', NOW + DAY, 'owner'), NOW)).toBe(
      false,
    );
    for (const status of ['accepted', 'revoked', 'expired'] as const) {
      expect(canRevoke(invitation(status, NOW + DAY), NOW)).toBe(false);
    }
  });
});

describe('canNotify', () => {
  test('a pending, unexpired invitation of any role', () => {
    expect(canNotify(invitation('pending', NOW + 1), NOW)).toBe(true);
    expect(canNotify(invitation('pending', NOW + 1, 'owner'), NOW)).toBe(true);
    expect(canNotify(invitation('pending', NOW), NOW)).toBe(false);
    expect(canNotify(invitation('accepted', NOW + DAY), NOW)).toBe(false);
  });
});

describe('daysUntilExpiry', () => {
  test('counts started days left, never below zero', () => {
    expect(daysUntilExpiry(NOW + 7 * DAY, NOW)).toBe(7);
    expect(daysUntilExpiry(NOW + 6 * DAY + 1, NOW)).toBe(7);
    expect(daysUntilExpiry(NOW + DAY, NOW)).toBe(1);
    expect(daysUntilExpiry(NOW + 1, NOW)).toBe(1);
    expect(daysUntilExpiry(NOW, NOW)).toBe(0);
    expect(daysUntilExpiry(NOW - DAY, NOW)).toBe(0);
  });
});

describe('canRemove', () => {
  const me = '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
  const other = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';

  test('another seller only: never the owner themselves or another owner', () => {
    expect(canRemove({ role: 'seller', userId: other }, me)).toBe(true);
    expect(canRemove({ role: 'owner', userId: me }, me)).toBe(false);
    expect(canRemove({ role: 'owner', userId: other }, me)).toBe(false);
    // A seller row with the viewer's own id cannot happen for an owner, and is refused anyway.
    expect(canRemove({ role: 'seller', userId: me }, me)).toBe(false);
  });
});

describe('canManageTeam', () => {
  test('owners only', () => {
    expect(canManageTeam('owner')).toBe(true);
    expect(canManageTeam('seller')).toBe(false);
  });
});
