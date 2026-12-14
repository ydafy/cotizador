// Per-weight import: the package index would bundle every Roboto Slab weight.
import { RobotoSlab_700Bold } from '@expo-google-fonts/roboto-slab/700Bold';

import type { slabFonts } from './tokens';

/** The font files to load before the splash screen hides, keyed by family name. */
export const fontAssets: Record<
  (typeof slabFonts)[keyof typeof slabFonts],
  number
> = {
  RobotoSlab_700Bold,
};
