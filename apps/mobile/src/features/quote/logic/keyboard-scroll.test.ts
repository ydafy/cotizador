import { describe, expect, test } from 'bun:test';

import { scrollToReveal } from './keyboard-scroll';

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
