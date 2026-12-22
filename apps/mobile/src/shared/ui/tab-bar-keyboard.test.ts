import { describe, expect, test } from 'bun:test';

import { keyboardHidesTabBar } from './tab-bar-keyboard';

describe('keyboardHidesTabBar (#182: Android lifts the bar over the keyboard)', () => {
  test('on Android the bar hides only while the keyboard is open', () => {
    expect(keyboardHidesTabBar('android', true)).toBe(true);
    expect(keyboardHidesTabBar('android', false)).toBe(false);
  });

  test('on iOS the bar stays, because the keyboard covers it', () => {
    expect(keyboardHidesTabBar('ios', true)).toBe(false);
    expect(keyboardHidesTabBar('ios', false)).toBe(false);
  });
});
