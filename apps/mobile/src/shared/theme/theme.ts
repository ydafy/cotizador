import { createBox, createText, createTheme, useTheme } from '@shopify/restyle';

import { borderRadii, darkColors, fonts, lightColors, spacing } from './tokens';

const base = {
  spacing,
  borderRadii,
  breakpoints: { phone: 0, tablet: 768 },
  textVariants: {
    defaults: {
      fontFamily: fonts.regular,
      fontSize: 16,
      lineHeight: 22,
      color: 'textPrimary',
    },
    // Big numbers and screen titles: condensed, like site signage.
    display: {
      fontFamily: fonts.condensedBold,
      fontSize: 44,
      lineHeight: 48,
      color: 'textPrimary',
    },
    brand: {
      fontFamily: fonts.condensedBold,
      fontSize: 30,
      lineHeight: 32,
      textTransform: 'uppercase',
      color: 'onHeader',
    },
    title: {
      fontFamily: fonts.condensedBold,
      fontSize: 26,
      lineHeight: 30,
      color: 'textPrimary',
    },
    // Section labels: condensed caps.
    label: {
      fontFamily: fonts.condensedSemibold,
      fontSize: 14,
      lineHeight: 18,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: 'textSecondary',
    },
    body: {
      fontFamily: fonts.regular,
      fontSize: 16,
      lineHeight: 22,
      color: 'textPrimary',
    },
    bodyStrong: {
      fontFamily: fonts.semibold,
      fontSize: 16,
      lineHeight: 22,
      color: 'textPrimary',
    },
    caption: {
      fontFamily: fonts.regular,
      fontSize: 13,
      lineHeight: 18,
      color: 'textSecondary',
    },
    button: {
      fontFamily: fonts.condensedBold,
      fontSize: 18,
      lineHeight: 22,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
  },
} as const;

export const lightTheme = createTheme({ ...base, colors: lightColors });
export type Theme = typeof lightTheme;
export const darkTheme: Theme = { ...lightTheme, colors: darkColors };

export const Box = createBox<Theme>();
export const Text = createText<Theme>();
export const useAppTheme = () => useTheme<Theme>();
