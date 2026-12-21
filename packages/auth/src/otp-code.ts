const CODE = /^\d{6}$/;

/** Auth's minimum time between two codes for a number (auth.sms.max_frequency). */
export const RESEND_SECONDS = 60;

/** The 6-digit code without spaces, or null when it is not 6 digits. */
export const parseCode = (input: string): string | null => {
  const code = input.replace(/\s/g, '');
  return CODE.test(code) ? code : null;
};

/** Whole seconds left before another code may be requested. */
export const secondsUntilResend = (sentAtMs: number, nowMs: number): number =>
  Math.max(0, RESEND_SECONDS - Math.floor((nowMs - sentAtMs) / 1000));
