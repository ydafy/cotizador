/**
 * Design tokens (ADR 0006, ADR 0008). Every value comes from
 * `@cotizador/design-tokens`, generated from its tokens.json. Screens never use
 * raw colors: they use the semantic roles (`accent`, `surface`, ...), so a
 * company accent or a new mode only changes the token source.
 */
import { colors, space, type ColorRole } from '@cotizador/design-tokens';

export type { ColorRole };

export const lightColors: Record<ColorRole, string> = colors.light;
export const darkColors: Record<ColorRole, string> = colors.dark;

/** Royal cubit: digit 4 px, palm 16 px. */
export const spacing = space;

// Sillar: inputs are square and blocks are chamfered (the <Sillar> component), never rounded.
export const borderRadii = {
  none: 0,
} as const;

/** Roboto Slab family per weight, as registered by `fontAssets` in fonts.ts. */
export const slabFonts = {
  700: 'RobotoSlab_700Bold',
} as const;
