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
