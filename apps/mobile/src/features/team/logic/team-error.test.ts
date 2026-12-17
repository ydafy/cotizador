import { describe, expect, test } from 'bun:test';

import { REQUEST_TIMEOUT_MESSAGE } from '@/shared/supabase/request-timeout';

import { describeTeamFailure, teamErrorKey } from './team-error';

// PostgREST error bodies as the local stack returns them.
const duplicate = {
  code: '23505',
  details:
    'Key (company_id, phone_e164)=(0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a, +525500000001) already exists.',
  hint: null,
  message:
    'duplicate key value violates unique constraint "invitations_company_id_phone_e164_idx"',
};
const rlsRefusal = {
  code: '42501',
  details: null,
  hint: null,
  message: 'new row violates row-level security policy for table "invitations"',
};

describe('teamErrorKey', () => {
  test('a duplicate pending invitation has its own message', () => {
    expect(teamErrorKey('invite', duplicate, 409)).toBe('duplicatePending');
  });

  // invitations_check_target (supabase/schemas/10_companies.sql) refuses an
  // invitation for an active member when the app's own check raced a claim.
  test("the database's already-a-member refusal has the app's message", () => {
    expect(
      teamErrorKey(
        'invite',
        {
          code: 'P0001',
          details: null,
          hint: null,
          message: 'already_a_member',
        },
        400,
      ),
    ).toBe('alreadyMember');
  });

  test('another raised refusal stays unknown', () => {
    expect(
      teamErrorKey(
        'invite',
        { code: 'P0001', message: 'company_has_owner' },
        400,
      ),
    ).toBe('unknown');
  });

  test('a unique violation outside inviting is unknown', () => {
    expect(teamErrorKey('revoke', duplicate, 409)).toBe('unknown');
  });

  test('an RLS or grant refusal is notAllowed at every step', () => {
    for (const step of ['load', 'invite', 'revoke', 'remove'] as const) {
      expect(teamErrorKey(step, rlsRefusal, 403)).toBe('notAllowed');
    }
    expect(
      teamErrorKey(
        'invite',
        {
          code: '42501',
          message: 'permission denied for table invitations',
        },
        401,
      ),
    ).toBe('notAllowed');
  });

  test('a failed fetch is network', () => {
    expect(
      teamErrorKey(
        'load',
        { message: 'TypeError: Network request failed', code: '' },
        0,
      ),
    ).toBe('network');
    expect(
      teamErrorKey('invite', new TypeError('Network request failed')),
    ).toBe('network');
  });

  test("the app's own request timeout is timeout", () => {
    expect(
      teamErrorKey(
        'remove',
        { message: `AbortError: ${REQUEST_TIMEOUT_MESSAGE}`, code: '' },
        0,
      ),
    ).toBe('timeout');
  });

  test('anything else is unknown', () => {
    expect(teamErrorKey('invite', { code: '23514', message: 'x' }, 400)).toBe(
      'unknown',
    );
    expect(teamErrorKey('load', 'not an error')).toBe('unknown');
    expect(teamErrorKey('load', null)).toBe('unknown');
  });
});

describe('describeTeamFailure', () => {
  test('keeps the step, status and code and drops the message and details', () => {
    const report = describeTeamFailure('invite', duplicate, 409);
    expect(report).toEqual({ step: 'invite', status: 409, code: '23505' });
    expect(JSON.stringify(report)).not.toContain('5500000001');
  });

  test('works without a code or a status', () => {
    expect(describeTeamFailure('load', 'boom')).toEqual({ step: 'load' });
    expect(describeTeamFailure('load', { message: 'x', code: '' }, 0)).toEqual({
      step: 'load',
      status: 0,
    });
  });
});
