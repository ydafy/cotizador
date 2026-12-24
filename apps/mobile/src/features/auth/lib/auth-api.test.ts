import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'bun:test';

import { createAppClient } from '@/shared/supabase/create-app-client';
import type { KeyValueStore } from '@/shared/supabase/encrypted-storage';

import {
  resolveMember,
  sendCode,
  sendFirstCode,
  signOut,
  verifyCode,
} from '@cotizador/auth/auth-api';

const URL_BASE = 'http://127.0.0.1:54321';
const PHONE = '+525500000001';

type Handler = (
  path: string,
  body: Record<string, unknown>,
  init: RequestInit | undefined,
) => Promise<Response> | Response;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
};

// The app's client with a fake server behind its fetch.
const fakeClient = (handle: Handler, timeoutMs?: number) => {
  const storage = memoryStore();
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  const client = createAppClient({
    url: URL_BASE,
    key: 'sb_publishable_test',
    storage,
    autoRefreshToken: false,
    timeoutMs,
    fetch: async (input, init) => {
      const path = new URL(input instanceof Request ? input.url : String(input))
        .pathname;
      const parsed: unknown =
        typeof init?.body === 'string' && init.body !== ''
          ? JSON.parse(init.body)
          : {};
      const body =
        parsed !== null && typeof parsed === 'object'
          ? Object.fromEntries(Object.entries(parsed))
          : {};
      requests.push({ path, body });
      return handle(path, body, init);
    },
  });
  return { client, storage, requests };
};

const base64url = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const sessionBody = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${base64url({ alg: 'HS256' })}.${base64url({ sub: 'user-1', exp })}.c2ln`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'refresh-token',
    user: {
      id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
      aud: 'authenticated',
      role: 'authenticated',
      phone: PHONE.slice(1),
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-12-16T18:00:00Z',
    },
  };
};

const otpChannels = (
  requests: { path: string; body: Record<string, unknown> }[],
) =>
  requests.filter((r) => r.path === '/auth/v1/otp').map((r) => r.body.channel);

describe('sendFirstCode', () => {
  test('a failed WhatsApp send is retried once by SMS', async () => {
    const { client, requests } = fakeClient((path, body) =>
      body.channel === 'whatsapp'
        ? json(500, {
            code: 500,
            error_code: 'unexpected_failure',
            msg: 'Twilio error',
          })
        : json(200, {}),
    );
    const result = await sendFirstCode(client, PHONE, 'whatsapp');
    // The WhatsApp failure is reported even though the code went by SMS.
    expect(result).toMatchObject({
      ok: true,
      channel: 'sms',
      whatsappReport: { step: 'send', status: 500, channel: 'whatsapp' },
    });
    expect(result).not.toHaveProperty('report');
    expect(otpChannels(requests)).toEqual(['whatsapp', 'sms']);
  });

  test('a WhatsApp send that timed out goes on by WhatsApp, without an SMS, and is reported', async () => {
    const { client, requests } = fakeClient(
      (_path, _body, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason);
          });
        }),
      30,
    );
    const result = await sendFirstCode(client, PHONE, 'whatsapp');
    expect(result).toMatchObject({
      ok: true,
      channel: 'whatsapp',
      report: { step: 'send', status: 0, channel: 'whatsapp' },
    });
    expect(JSON.stringify(result)).not.toContain('5500000001');
    expect(otpChannels(requests)).toEqual(['whatsapp']);
  });

  test('a WhatsApp send that could not connect stays an error, without an SMS', async () => {
    const { client, requests } = fakeClient(() => {
      throw new TypeError('Network request failed');
    });
    expect(await sendFirstCode(client, PHONE, 'whatsapp')).toEqual({
      ok: false,
      error: 'network',
    });
    expect(otpChannels(requests)).toEqual(['whatsapp']);
  });

  test('a rate-limited SMS fallback shows the rate limit', async () => {
    const { client, requests } = fakeClient((_path, body) =>
      body.channel === 'whatsapp'
        ? json(500, { code: 500, error_code: 'unexpected_failure', msg: 'x' })
        : json(429, {
            code: 429,
            error_code: 'over_sms_send_rate_limit',
            msg: 'For security purposes, you can only request this after 59 seconds.',
          }),
    );
    const result = await sendFirstCode(client, PHONE, 'whatsapp');
    // The WhatsApp failure is still reported, next to the SMS error the user sees.
    expect(result).toMatchObject({
      ok: false,
      error: 'rateLimited',
      whatsappReport: { step: 'send', status: 500, channel: 'whatsapp' },
    });
    expect(result).not.toHaveProperty('report');
    expect(otpChannels(requests)).toEqual(['whatsapp', 'sms']);
  });

  test('an SMS fallback that timed out goes on by SMS, and both failures are reported', async () => {
    const { client, requests } = fakeClient(
      (_path, body, init) =>
        body.channel === 'whatsapp'
          ? json(500, { code: 500, error_code: 'unexpected_failure', msg: 'x' })
          : new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(init.signal?.reason);
              });
            }),
      30,
    );
    const result = await sendFirstCode(client, PHONE, 'whatsapp');
    expect(result).toMatchObject({
      ok: true,
      channel: 'sms',
      whatsappReport: { step: 'send', status: 500, channel: 'whatsapp' },
      report: { step: 'send', status: 0, channel: 'sms' },
    });
    expect(JSON.stringify(result)).not.toContain('5500000001');
    expect(otpChannels(requests)).toEqual(['whatsapp', 'sms']);
  });

  test('a refused or rate-limited number is not retried', async () => {
    for (const [status, code, error] of [
      [403, 'unknown', 'notInvited'],
      [429, 'over_sms_send_rate_limit', 'rateLimited'],
    ] as const) {
      const { client, requests } = fakeClient(() =>
        json(status, { code: status, error_code: code, msg: 'no' }),
      );
      const result = await sendFirstCode(client, PHONE, 'whatsapp');
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toBe(error);
      expect(otpChannels(requests)).toEqual(['whatsapp']);
    }
  });

  test('a WhatsApp send that works stays on WhatsApp; an SMS send is never retried', async () => {
    const sent = fakeClient(() => json(200, {}));
    expect(await sendFirstCode(sent.client, PHONE, 'whatsapp')).toEqual({
      ok: true,
      channel: 'whatsapp',
    });
    const failing = fakeClient(() =>
      json(500, { code: 500, error_code: 'unexpected_failure', msg: 'x' }),
    );
    const result = await sendFirstCode(failing.client, PHONE, 'sms');
    expect(!result.ok && result.error).toBe('unknown');
    expect(otpChannels(failing.requests)).toEqual(['sms']);
  });
});

describe('failure reports', () => {
  test('an unknown send failure carries a report without the phone', async () => {
    const { client } = fakeClient(() =>
      json(500, {
        code: 500,
        error_code: 'sms_send_failed',
        msg: `Error sending sms to ${PHONE.slice(1)}`,
      }),
    );
    const result = await sendCode(client, PHONE, 'sms');
    expect(result.ok).toBe(false);
    const report = !result.ok ? result.report : undefined;
    // Auth answers 500 and supabase-js reports it as a retryable fetch error.
    expect(report).toMatchObject({
      step: 'send',
      channel: 'sms',
      status: 500,
      name: 'AuthRetryableFetchError',
      message: 'Error sending sms to [number]',
    });
    expect(JSON.stringify(report)).not.toContain('5500000001');
  });

  test('a known failure carries no report', async () => {
    const { client } = fakeClient(() =>
      json(403, {
        code: 403,
        error_code: 'otp_expired',
        msg: 'Token has expired or is invalid',
      }),
    );
    expect(await verifyCode(client, PHONE, '000000')).toEqual({
      ok: false,
      error: 'invalidCode',
    });
  });

  test('an unknown claim failure carries a report without the phone', async () => {
    const { client } = fakeClient(() =>
      json(500, {
        code: 'XX000',
        message: `failed for ${PHONE}`,
        details: null,
        hint: null,
      }),
    );
    const result = await resolveMember(client);
    expect(result.kind).toBe('failed');
    const report = result.kind === 'failed' ? result.report : undefined;
    expect(report).toMatchObject({ step: 'load', status: 500, code: 'XX000' });
    expect(JSON.stringify(report)).not.toContain('5500000001');
  });
});

describe('signOut', () => {
  test('leaves the device signed out when the server cannot be reached', async () => {
    const { client, storage } = fakeClient((path) => {
      if (path === '/auth/v1/verify') {
        return json(200, sessionBody());
      }
      throw new TypeError('Network request failed');
    });
    expect(await verifyCode(client, PHONE, '111111')).toEqual({ ok: true });
    expect((await client.auth.getSession()).data.session).not.toBeNull();
    const events: string[] = [];
    client.auth.onAuthStateChange((event) => {
      events.push(event);
    });

    expect(await signOut(client)).toEqual({ ok: true });
    expect((await client.auth.getSession()).data.session).toBeNull();
    expect(storage.data.size).toBe(0);
    expect(events).toContain('SIGNED_OUT');
  });

  test('fails while the session may still be stored after an offline sign-out', async () => {
    // The store cannot remove the session, and the server cannot be reached.
    const { client, storage } = fakeClient((path) => {
      if (path === '/auth/v1/verify') {
        return json(200, sessionBody());
      }
      throw new TypeError('Network request failed');
    });
    expect(await verifyCode(client, PHONE, '111111')).toEqual({ ok: true });
    storage.removeItem = () => Promise.reject(new Error('store unavailable'));
    // With an expired access token, supabase-js 2.120 answers getSession() with no
    // session and the refresh error while the session stays in storage
    // (GoTrueClient __loadSession).
    client.auth.getSession = () =>
      Promise.resolve({
        data: { session: null },
        error: new AuthRetryableFetchError('Network request failed', 0),
      });

    const result = await signOut(client);
    expect(result.ok).toBe(false);
    expect(storage.data.size).toBeGreaterThan(0);
  });
});

describe('resolveMember', () => {
  test('a stalled request ends as a timeout failure after the timeout', async () => {
    const { client } = fakeClient(
      (_path, _body, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason);
          });
        }),
      30,
    );
    const started = Date.now();
    expect(await resolveMember(client)).toMatchObject({
      kind: 'failed',
      error: 'timeout',
      report: { step: 'load', status: 0 },
    });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  test('a company read that times out carries a report', async () => {
    const { client } = fakeClient(
      (path, _body, init) =>
        path === '/rest/v1/rpc/claim_invitation'
          ? json(200, {
              id: '0d1c2b3a-4f5e-4a7b-8c6d-9e8f7a6b5c4d',
              company_id: '1d1c2b3a-4f5e-4a7b-8c6d-9e8f7a6b5c4d',
              user_id: '3a2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d',
              role: 'owner',
              status: 'active',
              display_name: 'Dueña',
            })
          : new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(init.signal?.reason);
              });
            }),
      30,
    );
    expect(await resolveMember(client)).toMatchObject({
      kind: 'failed',
      error: 'timeout',
      report: { step: 'load', status: 0 },
    });
  });

  test('a claim that cannot connect carries no report', async () => {
    const { client } = fakeClient(() => {
      throw new TypeError('Network request failed');
    });
    expect(await resolveMember(client)).toEqual({
      kind: 'failed',
      error: 'network',
    });
  });
});
