import type { SessionState } from '@cotizador/auth/session-state';

/** The pause between two checks while the access screen waits for the network. */
export const AUTO_RETRY_MS = 5_000;

/**
 * Whether the first membership check failed only for lack of a connection, as in
 * an offline start with a session that is still valid. The app then checks again
 * by itself, so the user enters when the network returns.
 */
export const waitsForNetwork = (state: SessionState): boolean =>
  state.status === 'failed' &&
  (state.error === 'network' || state.error === 'timeout');
