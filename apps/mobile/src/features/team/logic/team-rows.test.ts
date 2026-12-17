import { describe, expect, test } from 'bun:test';

import {
  parseInvitationRow,
  parseInvitationRows,
  parseMemberRows,
  parseTimestamp,
} from './team-rows';

const memberRow = {
  id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  user_id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
  role: 'seller',
  display_name: 'Ana Pérez',
  phone_e164: '+525500000001',
};

const invitationRow = {
  id: '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  phone_e164: '+525500000001',
  display_name: 'Ana Pérez',
  role: 'seller',
  status: 'pending',
  created_at: '2026-12-16T18:00:00.123456+00:00',
  expires_at: '2026-12-23T18:00:00.123456+00:00',
};

describe('parseTimestamp', () => {
  test('reads what PostgREST returns for a timestamptz, to the millisecond', () => {
    expect(parseTimestamp('2026-12-23T18:00:00.123456+00:00')).toBe(
      Date.UTC(2026, 11, 23, 18, 0, 0, 123),
    );
    expect(parseTimestamp('2026-12-23T18:00:00+00:00')).toBe(
      Date.UTC(2026, 11, 23, 18),
    );
    expect(parseTimestamp('2026-12-23T12:00:00.5-06:00')).toBe(
      Date.UTC(2026, 11, 23, 18, 0, 0, 500),
    );
    expect(parseTimestamp('2026-12-23T18:00:00Z')).toBe(
      Date.UTC(2026, 11, 23, 18),
    );
  });

  test('refuses anything else', () => {
    for (const text of ['', 'mañana', '2026-12-23', '2026-12-23T18:00:00']) {
      expect(parseTimestamp(text)).toBeNull();
    }
  });
});

describe('parseMemberRows', () => {
  test('maps the rows', () => {
    expect(parseMemberRows([memberRow])).toEqual([
      {
        id: memberRow.id,
        userId: memberRow.user_id,
        role: 'seller',
        displayName: 'Ana Pérez',
        phoneE164: '+525500000001',
      },
    ]);
    expect(parseMemberRows([])).toEqual([]);
  });

  test('refuses a response that is not a list of members', () => {
    for (const data of [
      null,
      {},
      [{ ...memberRow, role: 'admin' }],
      [{ ...memberRow, id: 'x' }],
      [{ ...memberRow, phone_e164: '5500000001' }],
    ]) {
      expect(parseMemberRows(data)).toBeNull();
    }
  });
});

describe('parseInvitationRows', () => {
  test('maps the rows with their times in milliseconds', () => {
    expect(parseInvitationRows([invitationRow])).toEqual([
      {
        id: invitationRow.id,
        phoneE164: '+525500000001',
        displayName: 'Ana Pérez',
        role: 'seller',
        status: 'pending',
        createdAt: Date.UTC(2026, 11, 16, 18, 0, 0, 123),
        expiresAt: Date.UTC(2026, 11, 23, 18, 0, 0, 123),
      },
    ]);
  });

  test('refuses an unknown status or an unreadable time', () => {
    for (const row of [
      { ...invitationRow, status: 'deleted' },
      { ...invitationRow, expires_at: 'soon' },
      { ...invitationRow, created_at: null },
    ]) {
      expect(parseInvitationRows([row])).toBeNull();
      expect(parseInvitationRow(row)).toBeNull();
    }
  });

  test('parseInvitationRow reads one row', () => {
    expect(parseInvitationRow(invitationRow)?.id).toBe(invitationRow.id);
    expect(parseInvitationRow([invitationRow])).toBeNull();
  });
});
