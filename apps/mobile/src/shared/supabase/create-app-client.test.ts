import { describe, expect, test } from 'bun:test';

import { withTimeout } from './create-app-client';
import { REQUEST_TIMEOUT_MESSAGE, REQUEST_TIMEOUT_MS } from './request-timeout';

// A fetch that never answers; it rejects only when its signal aborts.
const stalledFetch = (input: RequestInfo | URL, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      reject(init.signal?.reason);
    });
  });

describe('withTimeout', () => {
  test('the app waits at most 15 seconds for a request', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(15_000);
  });

  test('aborts a stalled request after the timeout', async () => {
    const started = Date.now();
    const error: unknown = await withTimeout(
      stalledFetch,
      30,
    )('http://127.0.0.1/x').catch((caught: unknown) => caught);
    // supabase-js keeps the message, so the app can tell a timeout apart.
    expect(error).toMatchObject({
      name: 'AbortError',
      message: REQUEST_TIMEOUT_MESSAGE,
    });
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  test('returns an answer that arrives in time', async () => {
    const response = await withTimeout(
      async () => new Response('ok', { status: 200 }),
      1_000,
    )('http://127.0.0.1/x');
    expect(await response.text()).toBe('ok');
  });

  test("still follows the caller's own abort", async () => {
    const controller = new AbortController();
    const pending = withTimeout(stalledFetch, 60_000)('http://127.0.0.1/x', {
      signal: controller.signal,
    }).catch((caught: unknown) => caught);
    controller.abort();
    const error = await pending;
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(error).not.toMatchObject({ message: REQUEST_TIMEOUT_MESSAGE });
  });
});
