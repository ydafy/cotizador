/**
 * A fetch with the apps' request timeout, for the Supabase client. It imports
 * nothing from a platform, so the admin and Bun tests use it as is.
 */
import { REQUEST_TIMEOUT_MESSAGE } from './request-timeout';

export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

// Named AbortError so PostgREST does not retry it; the message marks it as
// the app's timeout (request-timeout.ts).
const timeoutError = () =>
  Object.assign(new Error(REQUEST_TIMEOUT_MESSAGE), { name: 'AbortError' });

// Statuses whose Response must have a null body (Fetch standard).
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

/**
 * A fetch that aborts a request whose answer, body included, does not finish
 * within `ms`, and fails with the timeout error instead of waiting forever. It
 * reads the body inside the deadline and returns it buffered: Supabase answers
 * are small, and a body that stalls after the headers is aborted too. The
 * caller's own signal still aborts it, with the fetch's own error.
 */
export const withTimeout =
  (fetchImpl: FetchLike, ms: number): FetchLike =>
  async (input, init) => {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ms);
    const outer = init?.signal;
    const forward = () => {
      controller.abort();
    };
    if (outer?.aborted) {
      controller.abort();
    } else {
      outer?.addEventListener('abort', forward, { once: true });
    }
    try {
      const response = await fetchImpl(input, {
        ...init,
        signal: controller.signal,
      });
      const body = NULL_BODY_STATUSES.has(response.status)
        ? null
        : await response.arrayBuffer();
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } catch (error) {
      throw timedOut ? timeoutError() : error;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', forward);
    }
  };
