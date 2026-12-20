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
