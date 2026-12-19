import Svg, { Circle, Path } from 'react-native-svg';

import { useAppTheme } from '@/shared/theme/theme';
import type { ColorRole } from '@/shared/theme/tokens';

// The artboard's icons, on its 20 × 20 grid. Decorative: the text next to each
// one says what it means, so screen readers skip them.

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

export function ChevronIcon({ color, size = DEFAULT_SIZE }: IconProps) {
  const stroke = useStroke(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" accessible={false}>
      <Path d="M7 4l6 6-6 6" fill="none" stroke={stroke} strokeWidth={2} />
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

export function WarningIcon({ color, size = DEFAULT_SIZE }: IconProps) {
  const stroke = useStroke(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" accessible={false}>
      <Path
        d="M10 2.5 18.5 17.5H1.5Z"
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M10 8v4.5M10 14.5v1.6" stroke={stroke} strokeWidth={2} />
    </Svg>
  );
}

export function ErrorIcon({ color, size = DEFAULT_SIZE }: IconProps) {
  const stroke = useStroke(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20" accessible={false}>
      <Path
        d="M6 2h8l4 4v8l-4 4H6l-4-4V6z"
        fill="none"
        stroke={stroke}
        strokeWidth={2}
      />
      <Path d="M10 6v5M10 13.2v1.6" stroke={stroke} strokeWidth={2} />
    </Svg>
  );
}
