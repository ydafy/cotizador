import type { AuthErrorKey } from './auth-error';
import { parseCode } from './otp-code';

export type GuardedRun<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs a submit at most once at a time. React state updates too late to stop
 * a second tap or an Enter fired in the same moment, so the screens keep one
 * guard each and every submit goes through it. A form also marks when its
 * screen is shown (`enter`) and gone (`leave`): a save that answers after the
 * user went Back must not navigate again (`present`).
 */
export type SubmitGuard = ReturnType<typeof createSubmitGuard>;

export function createSubmitGuard() {
  let running = false;
  let shown = false;
  return {
    enter() {
      shown = true;
    },
    leave() {
      shown = false;
    },
    present() {
      return shown;
    },
    async run<T>(task: () => Promise<T>): Promise<GuardedRun<T>> {
      if (running) {
        return { ran: false };
      }
      running = true;
      try {
        return { ran: true, value: await task() };
      } finally {
        running = false;
      }
    },
  };
}

/** How a verify ended: with Auth's answer, or with none (to be tried again). */
export type VerifyOutcome = 'done' | 'retry';

/** A failed verify with no answer from Auth lets the same code be sent again. */
export const verifyOutcome = (error: AuthErrorKey): VerifyOutcome =>
  error === 'network' || error === 'timeout' ? 'retry' : 'done';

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
