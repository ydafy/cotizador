import { describe, expect, test } from 'bun:test';

import { withTimeout } from './fetch-timeout';
import { REQUEST_TIMEOUT_MESSAGE } from './request-timeout';

// A fetch that never answers; it rejects only when its signal aborts, or at
// once when the signal is already aborted, as fetch does.
const stalledFetch = (_input: string | URL | Request, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    if (init?.signal?.aborted) {
      reject(init.signal.reason);
      return;
    }
    init?.signal?.addEventListener('abort', () => {
      reject(init.signal?.reason);
    });
  });

describe('withTimeout', () => {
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

  test('an already aborted signal aborts at once', async () => {
    const controller = new AbortController();
    controller.abort();
    const error: unknown = await withTimeout(stalledFetch, 60_000)(
      'http://127.0.0.1/x',
      { signal: controller.signal },
    ).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(error).not.toMatchObject({ message: REQUEST_TIMEOUT_MESSAGE });
  });
});
