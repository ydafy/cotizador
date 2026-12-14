import { useState, type ComponentProps } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  Box,
  useAppTheme,
  type BorderWidthKey,
  type ChamferKey,
} from '../theme/theme';
import type { ColorRole } from '../theme/tokens';

import { chamferPath } from './sillar-geometry';

// The Sillar draws its own edge, so Box's borderWidth gives way to the token key.
type SillarProps = Omit<ComponentProps<typeof Box>, 'borderWidth'> & {
  chamfer?: ChamferKey;
  edge: ColorRole;
  fill: ColorRole;
  borderWidth?: BorderWidthKey;
};

/**
 * A chamfered block of the Sillar direction (ADR 0008), the only place that
 * draws the 45° corners. The edge and the fill are two SVG paths behind the
 * children, as the artboard's `.ch` and `.ch::before`. No shadow or elevation.
 */
export function Sillar({
  chamfer = 'm',
  edge,
  fill,
  borderWidth = 'default',
  onLayout,
  children,
  ...box
}: SillarProps) {
  const theme = useAppTheme();
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) =>
      current?.width === width && current.height === height
        ? current
        : { width, height },
    );
    onLayout?.(event);
  };

  const cut = theme.chamfers[chamfer];
  const inset = theme.borderWidths[borderWidth];

  return (
    <Box {...box} onLayout={handleLayout}>
      {size ? (
        <Svg
          style={StyleSheet.absoluteFill}
          width={size.width}
          height={size.height}
          pointerEvents="none"
        >
          <Path
            d={chamferPath(size.width, size.height, cut)}
            fill={theme.colors[edge]}
          />
          <Path
            d={chamferPath(size.width, size.height, cut, inset)}
            fill={theme.colors[fill]}
          />
        </Svg>
      ) : null}
      {children}
    </Box>
  );
}
