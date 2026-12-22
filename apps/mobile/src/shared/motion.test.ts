import { describe, expect, test } from 'bun:test';

import { skeletonPulse, toastMotion } from './motion';

describe('motion under reduce motion (S13, S14)', () => {
  test('the skeleton pulses only when the system allows motion', () => {
    expect(skeletonPulse(false)).toEqual({ minOpacity: 0.5, halfCycleMs: 800 });
    expect(skeletonPulse(true)).toBeNull();
  });

  test('before the system answers, the skeleton stays still', () => {
    expect(skeletonPulse(null)).toBeNull();
  });

  test('the toast slides down from above when motion is allowed', () => {
    expect(toastMotion(false)).toEqual({ offset: -16, durationMs: 200 });
  });

  test('under reduce motion, or before the system answers, the toast appears and leaves in place', () => {
    expect(toastMotion(true)).toEqual({ offset: 0, durationMs: 0 });
    expect(toastMotion(null)).toEqual({ offset: 0, durationMs: 0 });
  });
});
