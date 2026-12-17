import type { SubmitGuard } from '@/shared/submit-guard';

import { parseCode } from './otp-code';

/** How a verify ended: with Auth's answer, or with none (to be tried again). */
export type VerifyOutcome = 'done' | 'retry';

/**
 * Submits a code field by itself, once per entered code. A code counts as
 * submitted only when its verify ran and got an answer: one the guard dropped
 * (another request was in flight) or one with no answer submits again on the
 * next change. Android autofill can report the same code twice; the guard
 * drops the second while the first runs. A new entry (the field changed away
 * from a full code) submits again.
 */
export function createCodeAutoSubmit(guard: SubmitGuard) {
  let submitted: string | null = null;
  let latest: string | null = null;
  return {
    async onChange(
      text: string,
      verify: (code: string) => Promise<VerifyOutcome>,
    ): Promise<void> {
      const code = parseCode(text);
      latest = code;
      if (!code) {
        submitted = null;
        return;
      }
      if (code === submitted) {
        return;
      }
      const run = await guard.run(() => verify(code));
      if (run.ran && run.value === 'done' && latest === code) {
        submitted = code;
      }
    },
    /** Forgets the submitted code, after a new code was sent. */
    reset() {
      submitted = null;
      latest = null;
    },
  };
}
