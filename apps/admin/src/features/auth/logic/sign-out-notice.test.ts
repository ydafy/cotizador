import { describe, expect, test } from 'bun:test';

import { failedForAfter, showsSignOutFailed } from './sign-out-notice';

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

describe('failedForAfter', () => {
  test('forgets the failed sign-out once the session ends', () => {
    expect(failedForAfter('user-1', null)).toBeNull();
  });

  test('so the same user signing in again sees no notice', () => {
    const failedFor = failedForAfter('user-1', null);
    expect(showsSignOutFailed(failedFor, 'user-1')).toBe(false);
  });

  test('keeps it while the session is still open', () => {
    expect(failedForAfter('user-1', 'user-1')).toBe('user-1');
  });
});
