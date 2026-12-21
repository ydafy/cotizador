import type { SubmitGuard } from '@cotizador/auth/submit-guard';

export {
  createSubmitGuard,
  type GuardedRun,
  type SubmitGuard,
} from '@cotizador/auth/submit-guard';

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
