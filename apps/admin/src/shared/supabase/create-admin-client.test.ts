import { describe, expect, test } from 'bun:test';

import { resolveMember, verifyCode } from '@cotizador/auth/auth-api';

import { createAdminClient } from './create-admin-client';

const ENV = {
  supabaseUrl: 'http://127.0.0.1:1',
  supabasePublishableKey: 'test-placeholder-not-a-credential',
};

// A fetch that never answers; it rejects only when its signal aborts.
const stalledFetch = (_input: string | URL | Request, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      reject(init.signal?.reason);
    });
  });

describe('createAdminClient', () => {
  test('a membership read with no answer ends as a timeout', async () => {
    const client = createAdminClient(ENV, {
      fetch: stalledFetch,
      timeoutMs: 30,
    });
    const result = await resolveMember(client);
    expect(result).toMatchObject({ kind: 'failed', error: 'timeout' });
  });

  test('a code check with no answer ends as a timeout', async () => {
    const client = createAdminClient(ENV, {
      fetch: stalledFetch,
      timeoutMs: 30,
    });
    const result = await verifyCode(client, '+525500000001', '111111');
    expect(result).toMatchObject({ ok: false, error: 'timeout' });
  });

  test('sends the publishable key on every request', async () => {
    const seen: (string | null)[] = [];
    const client = createAdminClient(ENV, {
      fetch: async (_input, init) => {
        seen.push(new Headers(init?.headers).get('apikey'));
        return new Response(JSON.stringify({ message: 'nope' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    await resolveMember(client);
    expect(seen).toEqual(['test-placeholder-not-a-credential']);
  });
});
