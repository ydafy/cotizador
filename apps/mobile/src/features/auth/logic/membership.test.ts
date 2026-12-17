import { describe, expect, test } from 'bun:test';

import { parseClaimResponse, parseCompanyResponse } from './membership';

const membershipRow = {
  id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  company_id: '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a',
  user_id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
  invitation_id: '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  role: 'seller',
  status: 'active',
  display_name: 'Ana Pérez',
  phone_e164: '+525500000001',
  created_at: '2026-12-16T18:00:00.000000+00:00',
  removed_at: null,
  removed_by: null,
};

describe('parseClaimResponse', () => {
  test('a membership row is claimed', () => {
    expect(
      parseClaimResponse({ data: membershipRow, error: null, status: 200 }),
    ).toEqual({
      kind: 'claimed',
      membership: {
        id: membershipRow.id,
        companyId: membershipRow.company_id,
        userId: membershipRow.user_id,
        role: 'seller',
        displayName: 'Ana Pérez',
      },
    });
  });

  test('an owner membership keeps its role', () => {
    const result = parseClaimResponse({
      data: { ...membershipRow, role: 'owner' },
      error: null,
      status: 200,
    });
    expect(result.kind === 'claimed' && result.membership.role).toBe('owner');
  });

  test('no_pending_invitation is no-invitation', () => {
    expect(
      parseClaimResponse({
        data: null,
        error: {
          code: 'P0001',
          message: 'no_pending_invitation',
          details: null,
          hint: null,
        },
        status: 400,
      }),
    ).toEqual({ kind: 'no-invitation' });
  });

  test('a failed fetch fails as network', () => {
    expect(
      parseClaimResponse({
        data: null,
        error: { code: '', message: 'TypeError: Network request failed' },
        status: 0,
      }),
    ).toEqual({ kind: 'failed', error: 'network' });
  });

  test('a row that is not an active membership fails as unknown', () => {
    for (const data of [
      null,
      {},
      { ...membershipRow, status: 'removed' },
      { ...membershipRow, role: 'admin' },
      { ...membershipRow, id: 'not-a-uuid' },
      { ...membershipRow, display_name: '' },
    ]) {
      expect(parseClaimResponse({ data, error: null, status: 200 })).toEqual({
        kind: 'failed',
        error: 'unknown',
      });
    }
  });
});

describe('parseCompanyResponse', () => {
  test('returns the company name', () => {
    expect(
      parseCompanyResponse({
        data: { name: 'Concretos del Norte' },
        error: null,
        status: 200,
      }),
    ).toEqual({ ok: true, name: 'Concretos del Norte' });
  });

  test('fails on an error or a row without a name', () => {
    expect(
      parseCompanyResponse({
        data: null,
        error: { code: 'PGRST116', message: 'no rows' },
        status: 406,
      }),
    ).toEqual({ ok: false, error: 'unknown' });
    expect(
      parseCompanyResponse({ data: { name: '' }, error: null, status: 200 }),
    ).toEqual({ ok: false, error: 'unknown' });
    expect(
      parseCompanyResponse({ data: null, error: { message: 'x' }, status: 0 }),
    ).toEqual({ ok: false, error: 'network' });
  });
});
