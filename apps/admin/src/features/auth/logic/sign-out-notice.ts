/**
 * Whether the "No se cerró tu sesión" notice shows: only while the user whose
 * sign-out failed is still the signed-in user. Another sign-in, or a session
 * that ended another way (expiry, another tab), hides it.
 */
export const showsSignOutFailed = (
  failedFor: string | null,
  userId: string | null,
): boolean => failedFor !== null && failedFor === userId;

/**
 * The user whose sign-out failed, after Auth reports a session change: a
 * session that ended any way forgets it, so the same user signing in again
 * gets a clean start.
 */
export const failedForAfter = (
  failedFor: string | null,
  userId: string | null,
): string | null => (userId === null ? null : failedFor);
