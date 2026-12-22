import Svg, { Path } from 'react-native-svg';

import { useAppTheme } from '@/shared/theme/theme';
import type { ColorRole } from '@/shared/theme/tokens';

// The artboard's symbols (design/costs-mix-designs), on a 20 × 20 grid.
const ICONS = {
  chevron: [{ d: 'M7 4l6 6-6 6' }],
  plus: [{ d: 'M10 3v14M3 10h14' }],
  warning: [
    { d: 'M10 2.5 18.5 17.5H1.5Z', strokeLinejoin: 'round' as const },
    { d: 'M10 8v4.5M10 14.5v1.6' },
  ],
  error: [{ d: 'M6 2h8l4 4v8l-4 4H6l-4-4V6z' }, { d: 'M10 6v5M10 13.2v1.6' }],
  close: [{ d: 'M4.5 4.5l11 11M15.5 4.5l-11 11' }],
  check: [{ d: 'M4 10.5l4 4 8-9' }],
  // The tab bar's symbols (design/owner-home), redrawn on the same grid.
  home: [{ d: 'M3 9.5 10 3.5l7 6V17h-4.5v-5h-5v5H3z' }],
  // A sheet with a folded corner and two lines: the seller's Cotizar tab.
  quote: [
    { d: 'M4.5 2.5h7.5l3.5 3.5v11.5h-11z' },
    { d: 'M12 2.5V6h3.5' },
    { d: 'M7.5 10.5h5M7.5 13.5h5' },
  ],
  catalog: [{ d: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z' }],
  team: [
    { d: 'M5 6.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0' },
    { d: 'M2.5 16.5c0-2.5 2.5-4 5-4s5 1.5 5 4' },
    { d: 'M12 7.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0' },
    { d: 'M12.5 12.5c2.5 0 5 1.2 5 3.8' },
  ],
  account: [
    { d: 'M6.7 6.5a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0-6.6 0' },
    { d: 'M3.5 17.5c0-3.3 3.3-5 6.5-5s6.5 1.7 6.5 5' },
  ],
} as const;

export type IconName = keyof typeof ICONS;

/** A line icon in a theme color; decorative, so a screen reader skips it. */
export function Icon({
  name,
  color,
  size = 18,
}: {
  name: IconName;
  color: ColorRole;
  size?: number;
}) {
  const theme = useAppTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ICONS[name].map((path) => (
        <Path
          key={path.d}
          d={path.d}
          fill="none"
          stroke={theme.colors[color]}
          strokeWidth={2}
          strokeLinejoin={
            'strokeLinejoin' in path ? path.strokeLinejoin : undefined
          }
        />
      ))}
    </Svg>
  );
}
