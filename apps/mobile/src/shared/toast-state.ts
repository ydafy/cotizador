/** What a toast means; a save that worked is the only one so far (S14). */
export type ToastTone = 'success';

/** What `useToast().show` takes. */
export interface ToastRequest {
  message: string;
  tone?: ToastTone;
}

export interface ShownToast {
  /** New for each `show`, so a replaced toast's timer cannot hide the next one. */
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ToastState {
  shown: ShownToast | null;
  lastId: number;
}

export const NO_TOAST: ToastState = { shown: null, lastId: 0 };

/** How long a toast stays before it leaves on its own (S14). */
export const TOAST_DURATION_MS = 3000;

/**
 * Shows a toast. One at a time: a new one replaces the one on screen, and its
 * time starts over, also for the same message again.
 */
export const showToast = (
  state: ToastState,
  request: ToastRequest,
): ToastState => {
  const id = state.lastId + 1;
  return {
    lastId: id,
    shown: { id, message: request.message, tone: request.tone ?? 'success' },
  };
};

/** Hides the toast `id`, if it is still the one on screen. */
export const hideToast = (state: ToastState, id: number): ToastState =>
  state.shown?.id === id ? { ...state, shown: null } : state;
