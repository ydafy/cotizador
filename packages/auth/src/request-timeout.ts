/** The longest the app waits for one request before it shows a failure with retry. */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * The message of the error a timed-out request fails with. supabase-js keeps a
 * failed fetch's message (auth-js as is, PostgREST after the error's name), so
 * the app tells its own timeout (the request may have reached the server)
 * apart from a connection that failed before any answer.
 */
export const REQUEST_TIMEOUT_MESSAGE = 'Request timed out';

/** Whether a failed request's message is the app's own timeout. */
export const isRequestTimeout = (message: string | undefined): boolean =>
  message?.endsWith(REQUEST_TIMEOUT_MESSAGE) ?? false;
