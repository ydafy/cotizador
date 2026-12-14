import { describe, expect, test } from 'bun:test';

import { buttonLook } from './button-look';

describe('buttonLook paints each Button state in the fill, never a ripple', () => {
  test.each([
    [
      'primary',
      false,
      {
        chamfer: 'l',
        borderWidth: 'default',
        edge: 'accentBorder',
        fill: 'accent',
        text: 'onAccent',
      },
    ],
    [
      'primary',
      true,
      {
        chamfer: 'l',
        borderWidth: 'default',
        edge: 'accentBorder',
        fill: 'accentPressed',
        text: 'onAccent',
      },
    ],
    [
      'secondary',
      false,
      {
        chamfer: 'l',
        borderWidth: 'strong',
        edge: 'border',
        fill: 'surface',
        text: 'textPrimary',
      },
    ],
    [
      'secondary',
      true,
      {
        chamfer: 'l',
        borderWidth: 'strong',
        edge: 'border',
        fill: 'surfaceMuted',
        text: 'textPrimary',
      },
    ],
  ] as const)('%s, pressed %p', (variant, pressed, look) => {
    expect(buttonLook(variant, { pressed, disabled: false })).toEqual(look);
  });

  // As the artboard's `.step:disabled`: divider edge and muted text, and a
  // press does not change it.
  test.each([
    ['primary', 'default'],
    ['secondary', 'strong'],
  ] as const)('a disabled %s button', (variant, borderWidth) => {
    const look = {
      chamfer: 'l',
      borderWidth,
      edge: 'divider',
      fill: 'surfaceMuted',
      text: 'textMuted',
    } as const;
    expect(buttonLook(variant, { pressed: false, disabled: true })).toEqual(
      look,
    );
    expect(buttonLook(variant, { pressed: true, disabled: true })).toEqual(
      look,
    );
  });
});
