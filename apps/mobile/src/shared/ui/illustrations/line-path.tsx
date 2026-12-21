import type { ReactNode } from 'react';
import Svg, { Path } from 'react-native-svg';

import { useAppTheme } from '@/shared/theme/theme';
import type { ColorRole } from '@/shared/theme/tokens';

import { strokeUnits } from './line-art';

/** The artboard's two weights: 1.5 px for outlines and arrows, 1 px for guides. */
const WEIGHT_PX = { line: 1.5, guide: 1 } as const;

export type LineWeight = keyof typeof WEIGHT_PX;

/** The stroke width in viewBox units of each weight, at the rendered width. */
export function lineWidths(
  renderedWidth: number,
  viewBoxWidth: number,
): Record<LineWeight, number> {
  return {
    line: strokeUnits(WEIGHT_PX.line, renderedWidth, viewBoxWidth),
    guide: strokeUnits(WEIGHT_PX.guide, renderedWidth, viewBoxWidth),
  };
}

/** One line of a drawing, in theme colors only (ADR 0006). */
export function LinePath({
  d,
  color,
  width,
  fill,
  dash,
}: {
  d: string;
  color: ColorRole;
  /** In viewBox units, from `lineWidths`. */
  width: number;
  fill?: ColorRole;
  /** Dash and gap, in viewBox units. */
  dash?: readonly [number, number];
}) {
  const { colors } = useAppTheme();
  return (
    <Path
      d={d}
      fill={fill ? colors[fill] : 'none'}
      stroke={colors[color]}
      strokeWidth={width}
      strokeLinejoin="miter"
      strokeDasharray={dash ? [...dash] : undefined}
    />
  );
}

/** A drawing that only decorates: screen readers skip it. */
export function DecorativeSvg({
  width,
  height,
  viewBox,
  children,
}: {
  width: number;
  height: number;
  viewBox: string;
  children: ReactNode;
}) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox={viewBox}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Svg>
  );
}
