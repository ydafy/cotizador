/**
 * Whether the "No se cerró tu sesión" notice shows: only while the user whose
 * sign-out failed is still the signed-in user. Another sign-in, or a session
 * that ended another way (expiry, another tab), hides it.
 */
export const showsSignOutFailed = (
  failedFor: string | null,
  userId: string | null,
): boolean => failedFor !== null && failedFor === userId;
