export type GuardedRun<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs a submit at most once at a time. React state updates too late to stop
 * a second tap or an Enter fired in the same moment, so the screens keep one
 * guard each and every submit goes through it. A form also marks when its
 * screen is shown (`enter`) and gone (`leave`): a save that answers after the
 * user went Back must not navigate again (`present`).
 */
export type SubmitGuard = ReturnType<typeof createSubmitGuard>;

/**
 * The focus effect of a form's screen: shown while it has focus. The header
 * Back, the footer's Cancel, a swipe or the hardware Back take the focus as
 * the screen starts going away, while it stays mounted for its transition,
 * so `present` turns false then, not at unmount. A screen pushed on top
 * takes the focus too, so a save that answers then does not go Back from it.
 */
export const presentWhileFocused = (guard: SubmitGuard) => (): (() => void) => {
  guard.enter();
  return () => {
    guard.leave();
  };
};

/**
 * A form screen's header Back: marks the guard as leaving, then goes. The
 * navigation it starts is queued, and a save that answers before the screen
 * loses focus would otherwise go Back a second time.
 */
export const leavingFirst =
  (guard: SubmitGuard, go: () => void) => (): void => {
    guard.leave();
    go();
  };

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
