import { describe, expect, test } from 'bun:test';

import {
  reachableOffset,
  revealFromDockOffset,
  revealOffset,
  scrollToReveal,
  type ScrollLayout,
} from './keyboard-scroll';

describe('scrollToReveal', () => {
  test('leaves the scroll alone when the field and its margin are in view', () => {
    expect(
      scrollToReveal(
        { top: 300, bottom: 344 },
        { scrollY: 100, height: 400 },
        24,
      ),
    ).toBeNull();
  });

  test('scrolls a field below the visible part up to its bottom edge', () => {
    // The distance field ends at 1044; the part above the keyboard is 400 high.
    expect(
      scrollToReveal(
        { top: 1000, bottom: 1044 },
        { scrollY: 500, height: 400 },
        24,
      ),
    ).toBe(668);
  });

  test('counts the margin: a field that fits but touches the edge scrolls', () => {
    expect(
      scrollToReveal(
        { top: 456, bottom: 500 },
        { scrollY: 100, height: 400 },
        24,
      ),
    ).toBe(124);
  });

  test('scrolls a field above the visible part down to its top edge', () => {
    expect(
      scrollToReveal(
        { top: 200, bottom: 244 },
        { scrollY: 500, height: 400 },
        24,
      ),
    ).toBe(176);
  });

  test('never scrolls above the start of the content', () => {
    expect(
      scrollToReveal(
        { top: 10, bottom: 54 },
        { scrollY: 300, height: 400 },
        24,
      ),
    ).toBe(0);
  });

  test('keeps the top in view when the field is taller than the visible part', () => {
    expect(
      scrollToReveal(
        { top: 1000, bottom: 1500 },
        { scrollY: 200, height: 300 },
        24,
      ),
    ).toBe(976);
  });

  test('does nothing while the visible part has no height yet', () => {
    expect(
      scrollToReveal(
        { top: 1000, bottom: 1044 },
        { scrollY: 0, height: 0 },
        24,
      ),
    ).toBeNull();
  });
});

// A quote scrolled to its end: 1012 px of content, plus the 188 px it leaves
// for the dock, in a scroll view from 61 to 761 px of a screen that ends at
// the tab bar.
const AT_THE_END: ScrollLayout = {
  scrollY: 500,
  contentHeight: 1012,
  viewportHeight: 700,
  viewportBottom: 761,
  screenHeight: 761,
  dockSpace: 188,
};
// The distance field, the last one: with its margin it ends with the content.
const DISTANCE = { top: 944, bottom: 988 };

describe('reachableOffset', () => {
  test('keeps an offset the scroll view can reach', () => {
    expect(reachableOffset(300, AT_THE_END)).toBe(300);
  });

  test('stops at the end of the content, with the space for the dock', () => {
    expect(reachableOffset(892, AT_THE_END)).toBe(500);
  });

  test('stops earlier while the dock is hidden and leaves no space', () => {
    expect(reachableOffset(892, { ...AT_THE_END, dockSpace: 0 })).toBe(312);
  });

  test('stops at the start of the content', () => {
    expect(reachableOffset(-8, AT_THE_END)).toBe(0);
  });

  test('stays at the start when the content is shorter than the scroll view', () => {
    expect(reachableOffset(100, { ...AT_THE_END, contentHeight: 400 })).toBe(0);
  });
});

describe('revealOffset', () => {
  // The keyboard hides the dock and leaves 400 px of the scroll view.
  const keyboardOpen = {
    ...AT_THE_END,
    viewportHeight: 400,
    viewportBottom: 461,
    dockSpace: 0,
  };

  test('reveals the distance over the keyboard after a jump past the end', () => {
    const scrollY = reachableOffset(892, AT_THE_END);
    expect(revealOffset(DISTANCE, { ...keyboardOpen, scrollY }, 24)).toBe(612);
  });

  test('reveals it when the tab bar hides with the keyboard and the screen grows', () => {
    const layout = { ...keyboardOpen, scrollY: 500, screenHeight: 844 };
    expect(revealOffset(DISTANCE, layout, 24)).toBe(612);
  });

  test('reads a kept offset past the end as the end', () => {
    // The scroll view grew when the keyboard closed, and its event is on the way.
    expect(
      revealOffset(DISTANCE, { ...AT_THE_END, scrollY: 892 }, 24),
    ).toBeNull();
    expect(
      revealOffset(DISTANCE, { ...keyboardOpen, scrollY: 892 }, 24),
    ).toBeNull();
  });

  test('never asks for an offset past the end', () => {
    // A margin larger than what the content leaves under the field.
    expect(revealOffset(DISTANCE, { ...keyboardOpen, scrollY: 500 }, 60)).toBe(
      612,
    );
  });

  test('does nothing when the scroll view is already as far as it goes', () => {
    expect(
      revealOffset(DISTANCE, { ...keyboardOpen, scrollY: 612 }, 60),
    ).toBeNull();
  });

  test('leaves a visible field alone', () => {
    expect(revealOffset({ top: 600, bottom: 644 }, AT_THE_END, 24)).toBeNull();
  });
});

describe('revealFromDockOffset', () => {
  test('reveals the field a dock covers when it comes back after the keyboard', () => {
    // The keyboard closed first: the scroll view fell back to its end, 312.
    expect(
      revealFromDockOffset(DISTANCE, { ...AT_THE_END, scrollY: 312 }, 24),
    ).toBe(500);
  });

  test('reveals the field a taller dock covers', () => {
    expect(
      revealFromDockOffset(DISTANCE, { ...AT_THE_END, dockSpace: 228 }, 24),
    ).toBe(540);
  });

  test('reveals the field when the tab bar comes back and the screen ends higher', () => {
    // Without the bar the scroll view was 783 px high, over a dock that took 222.
    expect(
      revealFromDockOffset(DISTANCE, { ...AT_THE_END, scrollY: 451 }, 24),
    ).toBe(500);
  });

  test('leaves a field above the dock alone', () => {
    expect(revealFromDockOffset(DISTANCE, AT_THE_END, 24)).toBeNull();
  });

  test('leaves the scroll alone when the user scrolled away from the field', () => {
    expect(
      revealFromDockOffset(DISTANCE, { ...AT_THE_END, scrollY: 0 }, 24),
    ).toBeNull();
    expect(
      revealFromDockOffset({ top: 200, bottom: 244 }, AT_THE_END, 24),
    ).toBeNull();
  });
});
