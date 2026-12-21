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

// A fetch whose headers arrive at once and whose body never ends; the body
// errors only when the signal aborts, as fetch does.
const stalledBodyFetch = (
  _input: string | URL | Request,
  init?: RequestInit,
) => {
  const body = new ReadableStream<Uint8Array>({
    start(stream) {
      stream.enqueue(new TextEncoder().encode('{"partial":'));
      init?.signal?.addEventListener('abort', () => {
        stream.error(init.signal?.reason);
      });
    },
  });
  return Promise.resolve(new Response(body, { status: 200 }));
};

describe('withTimeout', () => {
  test('aborts a body that stalls after the headers, within the timeout', async () => {
    const started = Date.now();
    const error: unknown = await withTimeout(
      stalledBodyFetch,
      30,
    )('http://127.0.0.1/x')
      .then((response) => response.text())
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      name: 'AbortError',
      message: REQUEST_TIMEOUT_MESSAGE,
    });
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  test('keeps the status and headers of an answer with no body', async () => {
    const response = await withTimeout(
      async () =>
        new Response(null, {
          status: 204,
          headers: { 'content-range': '0-0/1' },
        }),
      1_000,
    )('http://127.0.0.1/x');
    expect(response.status).toBe(204);
    expect(response.headers.get('content-range')).toBe('0-0/1');
    expect(await response.text()).toBe('');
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
