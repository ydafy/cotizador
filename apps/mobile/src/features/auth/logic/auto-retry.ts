import type { MemberResult } from '@cotizador/auth/session-state';

const FIRST_PAUSE_MS = 5_000;
const LONGEST_PAUSE_MS = 60_000;
/** The part of a pause that chance can take off, so waiting apps spread out. */
const VARIATION = 0.2;
const SILENT_REPEAT_MS = 15_000;

/**
 * Whether the membership check failed only for lack of a connection. It chooses
 * the text of the access screen, not the retries: those follow every failure.
 */
export const waitsForNetwork = (resolved: MemberResult | null): boolean =>
  resolved?.kind === 'failed' &&
  (resolved.error === 'network' || resolved.error === 'timeout');

/**
 * Plans the next automatic membership check. On the access screen every failure
 * plans one, after a pause that doubles. A member's failed check is repeated
 * once. Only the newest check's answer plans, and a new check cancels the plan,
 * so a planned check never replaces a running one and none has to be skipped.
 */
export const checkSchedule = (ask: () => void, random = Math.random) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  // Whether the running check is one this schedule asked for.
  let automatic = false;

  const cancel = () => {
    clearTimeout(timer);
  };
  const plan = (ms: number) => {
    cancel();
    timer = setTimeout(() => {
      automatic = true;
      ask();
    }, ms);
  };
  return {
    /** The newest check answered; `shown` is the answer on screen before it. */
    answered: (shown: MemberResult | null, result: MemberResult): void => {
      const repeated = automatic;
      automatic = false;
      if (result.kind !== 'failed') {
        failures = 0;
      } else if (!shown || shown.kind === 'failed') {
        const pause = Math.min(
          FIRST_PAUSE_MS * 2 ** failures,
          LONGEST_PAUSE_MS,
        );
        failures += 1;
        plan(pause * (1 - VARIATION * random()));
      } else if (shown.kind === 'member' && !repeated) {
        plan(SILENT_REPEAT_MS);
      }
    },
    /** A new check starts, or there is nothing left to check. */
    cancel,
    /** The user asked, returned or left: the pauses and the repeat start over. */
    restart: (): void => {
      cancel();
      failures = 0;
      automatic = false;
    },
  };
};
