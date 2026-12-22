import { describe, expect, test } from 'bun:test';

import {
  dockBottom,
  dockClearance,
  dockOverlap,
  spaceBelowScreen,
} from './dock-layout';

// The quote screen's values: an 8 px gap over the safe area, 12 px at least.
const GAPS = { gap: 8, minGap: 12 };

describe('dockBottom', () => {
  test('floats the gap above the home indicator of an iPhone', () => {
    expect(dockBottom({ safeAreaBottom: 34, spaceBelow: 0, ...GAPS })).toBe(42);
  });

  test('floats the gap above the navigation bar of an Android phone', () => {
    expect(dockBottom({ safeAreaBottom: 48, spaceBelow: 0, ...GAPS })).toBe(56);
  });

  test('keeps the minimum gap on a screen with no bottom inset', () => {
    expect(dockBottom({ safeAreaBottom: 0, spaceBelow: 0, ...GAPS })).toBe(12);
  });

  test('floats only the gap above the tab bar of an iPhone, which already pads the home indicator', () => {
    // The tab bar is 49 px over the 34 px home indicator.
    expect(dockBottom({ safeAreaBottom: 34, spaceBelow: 83, ...GAPS })).toBe(8);
  });

  test('floats only the gap above the tab bar of an Android phone, which already pads the navigation bar', () => {
    expect(dockBottom({ safeAreaBottom: 48, spaceBelow: 97, ...GAPS })).toBe(8);
  });

  test('adds the part of the safe area that a bar under the screen leaves', () => {
    expect(dockBottom({ safeAreaBottom: 34, spaceBelow: 20, ...GAPS })).toBe(
      22,
    );
  });
});

describe('spaceBelowScreen', () => {
  test('is the tab bar under a screen that ends above it', () => {
    expect(spaceBelowScreen({ frameHeight: 844, screenHeight: 761 })).toBe(83);
  });

  test('is nothing for a screen that reaches the bottom of the display', () => {
    expect(spaceBelowScreen({ frameHeight: 844, screenHeight: 844 })).toBe(0);
  });

  test('is nothing for a rounding difference under a pixel', () => {
    expect(spaceBelowScreen({ frameHeight: 844, screenHeight: 843.67 })).toBe(
      0,
    );
  });

  test('is nothing before the screen is measured, so the dock clears the safe area', () => {
    expect(spaceBelowScreen({ frameHeight: 844, screenHeight: 0 })).toBe(0);
  });
});

describe('dockClearance', () => {
  test('is the dock and the space under it', () => {
    expect(dockClearance(180, 42)).toBe(222);
  });

  test('is nothing before the dock is measured', () => {
    expect(dockClearance(0, 42)).toBe(0);
  });
});

describe('dockOverlap', () => {
  test('covers the bottom of a scroll view that reaches the bottom of the screen', () => {
    expect(
      dockOverlap({ viewportBottom: 844, screenHeight: 844, clearance: 222 }),
    ).toBe(222);
  });

  test('covers nothing while the keyboard ends the scroll view above the dock', () => {
    // The keyboard takes 336 px, more than the dock's 222.
    expect(
      dockOverlap({ viewportBottom: 508, screenHeight: 844, clearance: 222 }),
    ).toBe(0);
  });

  test('covers the bottom of a scroll view in a screen that ends at the tab bar', () => {
    // The screen is 761 px tall above an 83 px tab bar; the dock is 180 px, 8 px above it.
    expect(
      dockOverlap({ viewportBottom: 761, screenHeight: 761, clearance: 188 }),
    ).toBe(188);
  });

  test('covers only the part of the dock below the end of the scroll view', () => {
    expect(
      dockOverlap({ viewportBottom: 744, screenHeight: 844, clearance: 222 }),
    ).toBe(122);
  });

  test('covers nothing while the dock is hidden or not measured', () => {
    expect(
      dockOverlap({ viewportBottom: 844, screenHeight: 844, clearance: 0 }),
    ).toBe(0);
  });
});
