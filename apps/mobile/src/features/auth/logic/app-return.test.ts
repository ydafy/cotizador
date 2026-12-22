import { describe, expect, test } from 'bun:test';

import { appReturn } from './app-return';

// How many times the user came back through these app states.
const returns = (...states: string[]): number => {
  let wasInBackground = false;
  let count = 0;
  for (const state of states) {
    const next = appReturn(wasInBackground, state);
    wasInBackground = next.wasInBackground;
    count += next.returned ? 1 : 0;
  }
  return count;
};

describe('appReturn', () => {
  test('counts background to active, also through inactive', () => {
    expect(returns('background', 'active')).toBe(1);
    expect(returns('inactive', 'background', 'inactive', 'active')).toBe(1);
  });

  test('ignores inactive alone, such as the notification shade', () => {
    expect(returns('active', 'inactive', 'active')).toBe(0);
    expect(returns('background', 'active', 'inactive', 'active')).toBe(1);
  });

  test('counts each return once', () => {
    expect(returns('background', 'active', 'active')).toBe(1);
    expect(returns('background', 'active', 'background', 'active')).toBe(2);
  });
});
