import { describe, expect, test } from 'bun:test';

import { createAppClient } from '@/shared/supabase/create-app-client';
import type { KeyValueStore } from '@/shared/supabase/encrypted-storage';

import { invite, loadTeam, removeSeller, revokeInvitation } from './team-api';

const URL_BASE = 'http://127.0.0.1:54321';
const COMPANY = '0d9e8f7a-6b5c-4d3e-9f2a-1b0c9d8e7f6a';
const PHONE = '+525500000001';

interface FakeRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  signal: AbortSignal | null | undefined;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
};

// The app's client with a fake PostgREST behind its fetch.
const fakeClient = (
  handle: (request: FakeRequest) => Response | Promise<Response>,
  timeoutMs?: number,
) => {
  const requests: FakeRequest[] = [];
  const client = createAppClient({
    url: URL_BASE,
    key: 'sb_publishable_test',
    storage: memoryStore(),
    autoRefreshToken: false,
    timeoutMs,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const request: FakeRequest = {
        method: init?.method ?? 'GET',
        path: url.pathname,
        query: url.searchParams,
        body:
          typeof init?.body === 'string' && init.body !== ''
            ? JSON.parse(init.body)
            : undefined,
        signal: init?.signal,
      };
      requests.push(request);
      return handle(request);
    },
  });
  return { client, requests };
};

const memberRow = {
  id: '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
  user_id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
  role: 'owner',
  display_name: 'Dueño Pérez',
  phone_e164: '+525500000003',
};

const invitationRow = {
  id: '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  phone_e164: PHONE,
  display_name: 'Ana Pérez',
  role: 'seller',
  status: 'pending',
  created_at: '2026-12-16T18:00:00.123456+00:00',
  expires_at: '2026-12-23T18:00:00.123456+00:00',
};

describe('loadTeam', () => {
  test("reads the company's active members and its invitations, newest first", async () => {
    const { client, requests } = fakeClient(({ path }) =>
      path === '/rest/v1/memberships'
        ? json(200, [memberRow])
        : json(200, [invitationRow]),
    );
    const result = await loadTeam(client, COMPANY);
    expect(result).toMatchObject({
      ok: true,
      members: [{ id: memberRow.id, role: 'owner' }],
      invitations: [{ id: invitationRow.id, status: 'pending' }],
    });
    const members = requests.find((r) => r.path === '/rest/v1/memberships');
    expect(members?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(members?.query.get('status')).toBe('eq.active');
    const invitations = requests.find((r) => r.path === '/rest/v1/invitations');
    expect(invitations?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(invitations?.query.get('order')).toBe('created_at.desc');
  });

  test('a row the app cannot read is unknown, with a report', async () => {
    const { client } = fakeClient(({ path }) =>
      path === '/rest/v1/memberships'
        ? json(200, [{ ...memberRow, role: 'admin' }])
        : json(200, []),
    );
    expect(await loadTeam(client, COMPANY)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'load', status: 200 },
    });
  });

  test('a refused read is notAllowed', async () => {
    const { client } = fakeClient(() =>
      json(401, {
        code: '42501',
        message: 'permission denied for table memberships',
      }),
    );
    expect(await loadTeam(client, COMPANY)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
  });
});

describe('invite', () => {
  const input = {
    companyId: COMPANY,
    phoneE164: PHONE,
    displayName: 'Ana Pérez',
  };

  test('inserts only company_id, phone_e164, display_name and role seller', async () => {
    const { client, requests } = fakeClient(({ method }) =>
      // `.single()` asks PostgREST for one object instead of a list.
      method === 'GET' ? json(200, []) : json(201, invitationRow),
    );
    const result = await invite(client, input);
    expect(result).toMatchObject({
      ok: true,
      invitation: { id: invitationRow.id, phoneE164: PHONE },
    });
    const insert = requests.find((r) => r.method === 'POST');
    expect(insert?.path).toBe('/rest/v1/invitations');
    expect(insert?.body).toEqual({
      company_id: COMPANY,
      phone_e164: PHONE,
      display_name: 'Ana Pérez',
      role: 'seller',
    });
    // Postgres sets status, invited_by and expires_at; the app never sends them.
    expect(insert?.query.get('columns')).toBeNull();
  });

  test('a phone that is already an active member is refused before any insert', async () => {
    const { client, requests } = fakeClient(() =>
      json(200, [{ phone_e164: '+525500000003' }, { phone_e164: PHONE }]),
    );
    expect(await invite(client, input)).toEqual({
      ok: false,
      error: 'alreadyMember',
    });
    const lookup = requests[0];
    expect(lookup?.path).toBe('/rest/v1/memberships');
    expect(lookup?.query.get('company_id')).toBe(`eq.${COMPANY}`);
    expect(lookup?.query.get('status')).toBe('eq.active');
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
  });

  test('a phone that no active member has goes on to the insert', async () => {
    const { client, requests } = fakeClient(({ method }) =>
      method === 'GET'
        ? json(200, [{ phone_e164: '+525500000003' }])
        : json(201, invitationRow),
    );
    expect(await invite(client, input)).toMatchObject({ ok: true });
    expect(requests.map((r) => r.method)).toEqual(['GET', 'POST']);
  });

  test('a members response the app cannot read is unknown, without an insert', async () => {
    const { client, requests } = fakeClient(() =>
      json(200, [{ phone_e164: 5500000001 }]),
    );
    expect(await invite(client, input)).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'invite', status: 200 },
    });
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
  });

  test('invite keeps the phone out of every request URL', async () => {
    // Sentry's breadcrumbs record request URLs; a phone there would ride on
    // the next event. The phone goes only in the insert body.
    for (const members of [[], [{ phone_e164: PHONE }]]) {
      const { client, requests } = fakeClient(({ method }) =>
        method === 'GET' ? json(200, members) : json(201, invitationRow),
      );
      await invite(client, input);
      expect(requests.length).toBeGreaterThan(0);
      for (const request of requests) {
        const query = decodeURIComponent(request.query.toString());
        expect(query).not.toContain('5500000001');
      }
    }
  });

  test('a duplicate pending invitation is duplicatePending, without a report', async () => {
    const { client } = fakeClient(({ method }) =>
      method === 'GET'
        ? json(200, [])
        : json(409, {
            code: '23505',
            details: `Key (company_id, phone_e164)=(${COMPANY}, ${PHONE}) already exists.`,
            hint: null,
            message:
              'duplicate key value violates unique constraint "invitations_company_id_phone_e164_idx"',
          }),
    );
    expect(await invite(client, input)).toEqual({
      ok: false,
      error: 'duplicatePending',
    });
  });

  test('an RLS refusal is notAllowed', async () => {
    const { client } = fakeClient(({ method }) =>
      method === 'GET'
        ? json(200, [])
        : json(403, {
            code: '42501',
            details: null,
            hint: null,
            message:
              'new row violates row-level security policy for table "invitations"',
          }),
    );
    expect(await invite(client, input)).toEqual({
      ok: false,
      error: 'notAllowed',
    });
  });

  test('an unknown failure carries a report without the phone', async () => {
    const { client } = fakeClient(({ method }) =>
      method === 'GET'
        ? json(200, [])
        : json(500, {
            code: 'XX000',
            message: `failed for ${PHONE}`,
            details: null,
            hint: null,
          }),
    );
    const result = await invite(client, input);
    expect(result).toEqual({
      ok: false,
      error: 'unknown',
      report: { step: 'invite', status: 500, code: 'XX000' },
    });
  });

  test('a stalled insert times out', async () => {
    const { client } = fakeClient(
      ({ method, ...request }) =>
        method === 'GET'
          ? json(200, [])
          : new Promise<Response>((_resolve, reject) => {
              // Never answers; the client's timeout aborts it.
              request.signal?.addEventListener('abort', () => {
                reject(request.signal?.reason);
              });
            }),
      30,
    );
    expect(await invite(client, input)).toMatchObject({
      ok: false,
      error: 'timeout',
      report: { step: 'invite', status: 0 },
    });
  });
});

describe('revokeInvitation', () => {
  test('sends only the status, for a pending invitation', async () => {
    const { client, requests } = fakeClient(() =>
      json(200, [{ id: invitationRow.id }]),
    );
    expect(await revokeInvitation(client, invitationRow.id)).toEqual({
      ok: true,
    });
    expect(requests).toHaveLength(1);
    const update = requests[0];
    expect(update?.method).toBe('PATCH');
    expect(update?.path).toBe('/rest/v1/invitations');
    expect(update?.body).toEqual({ status: 'revoked' });
    expect(update?.query.get('id')).toBe(`eq.${invitationRow.id}`);
    expect(update?.query.get('status')).toBe('eq.pending');
  });

  test('no row changed (accepted, expired, revoked, or hidden by RLS) is changed', async () => {
    const { client } = fakeClient(() => json(200, []));
    expect(await revokeInvitation(client, invitationRow.id)).toEqual({
      ok: false,
      error: 'changed',
    });
  });
});

describe('removeSeller', () => {
  test('sends only the status, for an active membership', async () => {
    const { client, requests } = fakeClient(() =>
      json(200, [{ id: memberRow.id }]),
    );
    expect(await removeSeller(client, memberRow.id)).toEqual({ ok: true });
    const update = requests[0];
    expect(update?.method).toBe('PATCH');
    expect(update?.path).toBe('/rest/v1/memberships');
    expect(update?.body).toEqual({ status: 'removed' });
    expect(update?.query.get('id')).toBe(`eq.${memberRow.id}`);
    expect(update?.query.get('status')).toBe('eq.active');
  });

  test('no row changed is changed; a failed fetch is network', async () => {
    expect(
      await removeSeller(fakeClient(() => json(200, [])).client, memberRow.id),
    ).toEqual({ ok: false, error: 'changed' });
    expect(
      await removeSeller(
        fakeClient(() => {
          throw new TypeError('Network request failed');
        }).client,
        memberRow.id,
      ),
    ).toEqual({ ok: false, error: 'network' });
  });
});
