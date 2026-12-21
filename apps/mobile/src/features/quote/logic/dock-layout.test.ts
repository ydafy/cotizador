import { describe, expect, test } from 'bun:test';

import { dockBottom, dockClearance, dockOverlap } from './dock-layout';

// The quote screen's values: an 8 px gap over the safe area, 12 px at least.
const GAPS = { gap: 8, minGap: 12 };

describe('dockBottom', () => {
  test('floats the gap above the home indicator of an iPhone', () => {
    expect(dockBottom({ safeAreaBottom: 34, bottomOffset: 0, ...GAPS })).toBe(
      42,
    );
  });

  test('floats the gap above the navigation bar of an Android phone', () => {
    expect(dockBottom({ safeAreaBottom: 48, bottomOffset: 0, ...GAPS })).toBe(
      56,
    );
  });

  test('keeps the minimum gap on a screen with no bottom inset', () => {
    expect(dockBottom({ safeAreaBottom: 0, bottomOffset: 0, ...GAPS })).toBe(
      12,
    );
  });

  test('sits the gap above a bar under it, which already covers the safe area', () => {
    expect(dockBottom({ safeAreaBottom: 34, bottomOffset: 90, ...GAPS })).toBe(
      98,
    );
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
