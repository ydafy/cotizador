import { parseCode } from './otp-code';

export type GuardedRun<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs a submit at most once at a time. React state updates too late to stop
 * a second tap or an Enter fired in the same moment, so the screens keep one
 * guard each and every submit goes through it.
 */
export function createSubmitGuard() {
  let running = false;
  return {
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

/**
 * Decides when a code field submits by itself: once per entered code. Android
 * autofill can fire the same change twice; the second one returns null. A new
 * entry (the field changed away from a full code) submits again.
 */
export function createCodeAutoSubmit() {
  let submitted: string | null = null;
  return {
    next(text: string): string | null {
      const code = parseCode(text);
      if (!code) {
        submitted = null;
        return null;
      }
      if (code === submitted) {
        return null;
      }
      submitted = code;
      return code;
    },
  };
}
