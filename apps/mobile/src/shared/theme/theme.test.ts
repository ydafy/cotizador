import { describe, expect, mock, test } from 'bun:test';

import { colors, typography } from '@cotizador/design-tokens';

// Restyle's entry loads react-native, which Bun cannot parse. Its createTheme
// returns the object unchanged; the component factories are not under test.
void mock.module('@shopify/restyle', () => ({
  createTheme: <T>(theme: T) => theme,
  createBox: () => null,
  createText: () => null,
  useTheme: () => null,
}));

const { darkTheme, lightTheme } = await import('./theme');

// The theme's variant name and the typography token it renders.
const variantTokens = [
  ['defaults', 'body'],
  ['body', 'body'],
  ['display', 'display'],
  ['brand', 'brand'],
  ['title', 'title'],
  ['label', 'label'],
  ['caption', 'caption'],
  ['button', 'button'],
] as const;

describe('the Restyle themes come from the generated tokens', () => {
  test('light colors equal colors.light for every role', () => {
    expect(lightTheme.colors).toEqual(colors.light);
  });

  test('dark colors equal colors.dark for every role', () => {
    expect(darkTheme.colors).toEqual(colors.dark);
  });

  test('the theme has exactly the mapped text variants', () => {
    expect(Object.keys(lightTheme.textVariants).toSorted()).toEqual(
      variantTokens.map(([variant]) => variant).toSorted(),
    );
  });

  // Slab uses the loaded Roboto Slab; sans is the system font, so no family.
  // No other key, such as textTransform, is set.
  test.each(variantTokens)(
    'text variant %s matches typography.%s',
    (variant, name) => {
      const token = typography[name];
      const { color: _color, ...style } = {
        color: undefined,
        ...lightTheme.textVariants[variant],
      };
      expect(style).toEqual({
        ...(token.fontFamily === 'slab'
          ? { fontFamily: 'RobotoSlab_700Bold' }
          : {}),
        fontSize: token.fontSize,
        fontWeight: token.fontWeight,
        lineHeight: token.lineHeight,
        letterSpacing: token.letterSpacing,
      });
    },
  );
});
