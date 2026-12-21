/**
 * Motion that stops when the system asks to reduce it (S13, S14). `null`
 * means the system has not answered yet, and counts as reduce, so nothing
 * moves before it may.
 */
type ReduceMotion = boolean | null;

/** The skeleton's soft pulse: its lowest opacity and half a cycle, or none. */
export const skeletonPulse = (
  reduceMotion: ReduceMotion,
): { minOpacity: number; halfCycleMs: number } | null =>
  reduceMotion === false ? { minOpacity: 0.5, halfCycleMs: 800 } : null;

/**
 * How the toast comes in and leaves: from `offset` px above its place, over
 * `durationMs`. Under reduce motion it appears and leaves in place.
 */
export const toastMotion = (
  reduceMotion: ReduceMotion,
): { offset: number; durationMs: number } =>
  reduceMotion === false
    ? { offset: -16, durationMs: 200 }
    : { offset: 0, durationMs: 0 };
