export type GuardedRun<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs a submit at most once at a time. React state updates too late to stop
 * a second tap or an Enter fired in the same moment, so the screens keep one
 * guard each and every submit goes through it.
 */
export type SubmitGuard = ReturnType<typeof createSubmitGuard>;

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
