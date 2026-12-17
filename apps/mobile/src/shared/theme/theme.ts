import { typography } from '@cotizador/design-tokens';
import { createBox, createText, createTheme, useTheme } from '@shopify/restyle';

import {
  borderRadii,
  borderWidths,
  chamfers,
  darkColors,
  lightColors,
  slabFonts,
  spacing,
} from './tokens';

type TypographyToken = (typeof typography)[keyof typeof typography];

/**
 * A text style from a typography token. Sans is the system font, so it sets no
 * family. Slab uses the Roboto Slab file loaded for the token's weight.
 */
const fromToken = (token: TypographyToken) => ({
  ...(token.fontFamily === 'slab'
    ? { fontFamily: slabFonts[token.fontWeight] }
    : {}),
  fontSize: token.fontSize,
  fontWeight: token.fontWeight,
  lineHeight: token.lineHeight,
  letterSpacing: token.letterSpacing,
});

const base = {
  spacing,
  borderRadii,
  chamfers,
  borderWidths,
  breakpoints: { phone: 0, tablet: 768 },
  textVariants: {
    defaults: { ...fromToken(typography.body), color: 'textPrimary' },
    // Big numbers and screen titles, in slab.
    display: { ...fromToken(typography.display), color: 'textPrimary' },
    brand: { ...fromToken(typography.brand), color: 'onHeader' },
    title: { ...fromToken(typography.title), color: 'textPrimary' },
    label: { ...fromToken(typography.label), color: 'textSecondary' },
    body: { ...fromToken(typography.body), color: 'textPrimary' },
    caption: { ...fromToken(typography.caption), color: 'textSecondary' },
    button: fromToken(typography.button),
    // Text typed in a field; 16 px so a focused field never zooms.
    input: { ...fromToken(typography.input), color: 'textPrimary' },
  },
} as const;

export const lightTheme = createTheme({ ...base, colors: lightColors });
export type Theme = typeof lightTheme;
export const darkTheme: Theme = { ...lightTheme, colors: darkColors };

export const Box = createBox<Theme>();
export const Text = createText<Theme>();
export const useAppTheme = () => useTheme<Theme>();
export type ChamferKey = keyof Theme['chamfers'];
export type BorderWidthKey = keyof Theme['borderWidths'];
