import { describe, expect, test } from 'bun:test';

import { chamferPath } from './sillar-geometry';

describe('chamferPath draws the octagon of the Sillar clip-path', () => {
  test('a 100 × 48 block with an 8 px chamfer', () => {
    expect(chamferPath(100, 48, 8)).toBe(
      'M8 0L92 0L100 8L100 40L92 48L8 48L0 40L0 8Z',
    );
  });

  test('an inset path moves in by the inset and cuts ci = c - inset × 0.586', () => {
    // 1.5 px border: ci = 8 - 0.879 = 7.121, inside a 97 × 45 box at (1.5, 1.5).
    expect(chamferPath(100, 48, 8, 1.5)).toBe(
      'M8.621 1.5L91.379 1.5L98.5 8.621L98.5 39.379L91.379 46.5L8.621 46.5L1.5 39.379L1.5 8.621Z',
    );
  });

  test('the inner chamfer never goes below zero', () => {
    expect(chamferPath(100, 48, 1, 3)).toBe(
      'M3 3L97 3L97 3L97 45L97 45L3 45L3 45L3 3Z',
    );
  });

  test('the chamfer is clamped to half the shorter side', () => {
    expect(chamferPath(40, 10, 12)).toBe(
      'M5 0L35 0L40 5L40 5L35 10L5 10L0 5L0 5Z',
    );
  });

  test('an inset path clamps its chamfer to half its own shorter side', () => {
    // Outer chamfer clamps to 5, inner to 5 - 1.172 = 3.828, then to 3 for a 36 × 6 box.
    expect(chamferPath(40, 10, 12, 2)).toBe(
      'M5 2L35 2L38 5L38 5L35 8L5 8L2 5L2 5Z',
    );
  });

  test.each([
    [0, 48],
    [100, 0],
    [-1, 48],
    [100, -5],
  ])('a %p × %p size draws nothing', (width, height) => {
    expect(chamferPath(width, height, 8)).toBe('');
  });

  test('an inset that eats the whole box draws nothing', () => {
    expect(chamferPath(4, 48, 8, 2)).toBe('');
  });
});
