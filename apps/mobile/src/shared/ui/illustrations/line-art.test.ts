import { describe, expect, test } from 'bun:test';

import { fitHeight, spaceAboveKeyboard, strokeUnits } from './line-art';

describe('strokeUnits keeps a line its width on screen at any size', () => {
  test('at the drawing size, a 1.5 px line is 1.5 units', () => {
    expect(strokeUnits(1.5, 200, 200)).toBe(1.5);
  });

  test('a drawing shrunk to 160 of 200 units draws thicker units', () => {
    // 1.5 px × 200 / 160 = 1.875 units, which the 0.8 scale paints at 1.5 px.
    expect(strokeUnits(1.5, 160, 200)).toBe(1.875);
  });

  test('a drawing enlarged to 340 of 170 units draws thinner units', () => {
    expect(strokeUnits(2, 340, 170)).toBe(1);
  });

  test.each([0, -10])('a %p px wide drawing keeps the width in px', (width) => {
    expect(strokeUnits(1.5, width, 200)).toBe(1.5);
  });
});

describe('fitHeight fits a drawing in the space left above the keyboard', () => {
  test('with room to spare, the drawing keeps its own height', () => {
    expect(fitHeight({ natural: 176, spare: 300, min: 64 })).toBe(176);
  });

  test('with exactly its height left, it keeps its height', () => {
    expect(fitHeight({ natural: 176, spare: 176, min: 64 })).toBe(176);
  });

  test('with less room, it shrinks to the whole pixels left', () => {
    expect(fitHeight({ natural: 176, spare: 75.6, min: 64 })).toBe(75);
  });

  test('with exactly the minimum left, it shrinks to the minimum', () => {
    expect(fitHeight({ natural: 176, spare: 64, min: 64 })).toBe(64);
  });

  test('below the minimum, it is hidden', () => {
    expect(fitHeight({ natural: 176, spare: 63.9, min: 64 })).toBe(0);
  });

  test('with no room at all, it is hidden', () => {
    expect(fitHeight({ natural: 176, spare: -40, min: 64 })).toBe(0);
  });

  test('with no keyboard, the room is unlimited', () => {
    expect(fitHeight({ natural: 176, spare: Infinity, min: 64 })).toBe(176);
  });
});

describe('spaceAboveKeyboard is what a drawing over a form can take', () => {
  // The keyboard and the drawing as measured on a Pixel 9, over a 200 px form.
  const PIXEL_9 = {
    keyboardTop: 631.2,
    drawingTop: 190.5,
    formHeight: 200,
    gap: 12,
    margin: 24,
  };

  test('leaves out the form, its gap and the margin over the keyboard', () => {
    expect(spaceAboveKeyboard(PIXEL_9)).toBeCloseTo(204.7, 5);
  });

  test('is unlimited while the keyboard is closed', () => {
    expect(spaceAboveKeyboard({ ...PIXEL_9, keyboardTop: null })).toBe(
      Infinity,
    );
  });

  test('is negative when the form alone does not fit, so the drawing hides', () => {
    const spare = spaceAboveKeyboard({ ...PIXEL_9, keyboardTop: 400 });
    expect(spare).toBeCloseTo(-26.5, 5);
    expect(fitHeight({ natural: 176, spare, min: 64 })).toBe(0);
  });
});
