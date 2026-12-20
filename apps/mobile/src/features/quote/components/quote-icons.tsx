import Svg, { Circle, Path } from 'react-native-svg';

import { useAppTheme } from '@/shared/theme/theme';
import type { ColorRole } from '@/shared/theme/tokens';

// The artboard's icons, on its 20 × 20 grid, that the shared `Icon` lacks:
// search, and the artboard's check, which the shared one draws shorter.
// Decorative: the text next to each one says what it means, so screen readers
// skip them.

type IconProps = { color: ColorRole; size?: number };

const DEFAULT_SIZE = 18;

function useStroke(color: ColorRole) {
  return useAppTheme().colors[color];
}

export function CheckIcon({ color, size = DEFAULT_SIZE }: IconProps) {
  const stroke = useStroke(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" accessible={false}>
      <Path
        d="M3 10.5l4.5 4.5L17 5"
        fill="none"
        stroke={stroke}
        strokeWidth={2}
      />
    </Svg>
  );
}

export function SearchIcon({ color, size = DEFAULT_SIZE }: IconProps) {
  const stroke = useStroke(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" accessible={false}>
      <Circle
        cx={8.5}
        cy={8.5}
        r={5.5}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
      />
      <Path d="M13 13l4.5 4.5" stroke={stroke} strokeWidth={2} />
    </Svg>
  );
}
