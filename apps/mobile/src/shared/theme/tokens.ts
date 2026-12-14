/**
 * Design tokens (ADR 0006). Screens never use raw colors: they use the semantic
 * roles below (`accent`, `surface`, ...), so a company accent or a new mode
 * only changes this folder. The brand: safety yellow and concrete grays.
 */
const palette = {
  yellow300: '#FFD95A',
  yellow400: '#FFCB2E',
  yellow500: '#FFC20E',
  yellow700: '#B88A00',
  concrete50: '#F5F4F1',
  concrete100: '#EBE9E4',
  concrete200: '#D9D6CF',
  concrete300: '#BDB9B0',
  concrete500: '#85817A',
  concrete600: '#5F5C56',
  concrete700: '#45433F',
  concrete850: '#252422',
  concrete900: '#1C1B1A',
  concrete950: '#131312',
  ink: '#121212',
  white: '#FFFFFF',
  green600: '#2E7D32',
  green300: '#7BC67E',
  red600: '#C62828',
  red300: '#F07A7A',
  orange600: '#C25E00',
  orange300: '#FFB74D',
};

export const lightColors = {
  background: palette.concrete100,
  surface: palette.white,
  surfaceMuted: palette.concrete50,
  border: palette.concrete200,
  textPrimary: palette.ink,
  textSecondary: palette.concrete600,
  textMuted: palette.concrete500,
  accent: palette.yellow500,
  accentPressed: palette.yellow400,
  onAccent: palette.ink,
  accentText: palette.yellow700,
  header: palette.yellow500,
  onHeader: palette.ink,
  inverse: palette.concrete900,
  onInverse: palette.white,
  success: palette.green600,
  warning: palette.orange600,
  danger: palette.red600,
  transparent: 'transparent',
};

export type ColorRole = keyof typeof lightColors;

export const darkColors: Record<ColorRole, string> = {
  background: palette.concrete950,
  surface: palette.concrete850,
  surfaceMuted: palette.concrete900,
  border: palette.concrete700,
  textPrimary: palette.concrete50,
  textSecondary: palette.concrete300,
  textMuted: palette.concrete500,
  accent: palette.yellow500,
  accentPressed: palette.yellow300,
  onAccent: palette.ink,
  accentText: palette.yellow500,
  header: palette.yellow500,
  onHeader: palette.ink,
  inverse: palette.concrete50,
  onInverse: palette.ink,
  success: palette.green300,
  warning: palette.orange300,
  danger: palette.red300,
  transparent: 'transparent',
};

export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
} as const;

export const borderRadii = {
  none: 0,
  s: 4,
  m: 8,
  l: 12,
  pill: 999,
} as const;

/** Font family names, as registered by `fontAssets` in fonts.ts. */
export const fonts = {
  regular: 'Barlow_400Regular',
  medium: 'Barlow_500Medium',
  semibold: 'Barlow_600SemiBold',
  condensedSemibold: 'BarlowCondensed_600SemiBold',
  condensedBold: 'BarlowCondensed_700Bold',
} as const;
