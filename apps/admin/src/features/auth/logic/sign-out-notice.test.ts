import { describe, expect, test } from 'bun:test';

import { showsSignOutFailed } from './sign-out-notice';

describe('showsSignOutFailed', () => {
  test('shows the notice to the user whose sign-out failed', () => {
    expect(showsSignOutFailed('user-1', 'user-1')).toBe(true);
  });

  test('hides it once another user signs in', () => {
    expect(showsSignOutFailed('user-1', 'user-2')).toBe(false);
  });

  test('hides it once the session ends another way', () => {
    expect(showsSignOutFailed('user-1', null)).toBe(false);
  });

  test('hides it when no sign-out failed', () => {
    expect(showsSignOutFailed(null, 'user-1')).toBe(false);
    expect(showsSignOutFailed(null, null)).toBe(false);
  });
});
