import { useState } from 'react';
import { Text as SvgText } from 'react-native-svg';

import { Box, useAppTheme } from '@/shared/theme/theme';

import { DecorativeSvg, LinePath, lineWidths } from './line-path';

const VIEW_W = 330;
const VIEW_H = 80;
/** The caption size of the artboard's labels, in viewBox units. */
const LABEL_SIZE = 13;

/**
 * The slab with its length, width and thickness arrows (the artboard's
 * `.slab-fig`), as wide as its container and 80/330 as tall. It explains the
 * three fields, so screen readers hear it as one image with `label`; the
 * words drawn in it come from the fields' own labels.
 */
export function SlabDiagram({
  lengthLabel,
  widthLabel,
  thicknessLabel,
  label,
}: {
  lengthLabel: string;
  widthLabel: string;
  thicknessLabel: string;
  label: string;
}) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const w = lineWidths(width, VIEW_W);
  const text = {
    fontSize: LABEL_SIZE,
    fill: colors.textSecondary,
  } as const;
  return (
    <Box
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ aspectRatio: VIEW_W / VIEW_H }}
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
      }}
    >
      {width > 0 ? (
        <DecorativeSvg
          width={width}
          height={(width * VIEW_H) / VIEW_W}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        >
          {/* The slab: top, front and side faces. */}
          <LinePath
            d="M66 46H186L240 22H120Z"
            color="textSecondary"
            fill="surface"
            width={w.line}
          />
          <LinePath
            d="M66 46H186V60H66Z"
            color="textSecondary"
            fill="surface"
            width={w.line}
          />
          <LinePath
            d="M186 46L240 22V36L186 60Z"
            color="textSecondary"
            fill="surface"
            width={w.line}
          />
          {/* Thickness. */}
          <LinePath
            d="M52 46L62 46M52 60L62 60"
            color="textMuted"
            width={w.guide}
          />
          <LinePath
            d="M56 46L56 60M59 50.5L56 46L53 50.5M53 55.5L56 60L59 55.5"
            color="accent"
            width={w.line}
          />
          <SvgText {...text} x={50} y={57.5} textAnchor="end">
            {thicknessLabel}
          </SvgText>
          {/* Width, along the side. */}
          <LinePath
            d="M187.2 62.7L191.7 72.8M241.2 38.7L245.7 48.8"
            color="textMuted"
            width={w.guide}
          />
          <LinePath
            d="M190.5 70.1L244.5 46.1M193.6 64.9L190.5 70.1L196.5 71.3M241.4 51.3L244.5 46.1L238.5 44.9"
            color="accent"
            width={w.line}
          />
          <SvgText {...text} x={252} y={64}>
            {widthLabel}
          </SvgText>
          {/* Length, along the front. */}
          <LinePath
            d="M66 63L66 77M186 63L186 77"
            color="textMuted"
            width={w.guide}
          />
          <LinePath
            d="M66 72L104 72M71 68.5L66 72L71 75.5M148 72L186 72M181 75.5L186 72L181 68.5"
            color="accent"
            width={w.line}
          />
          <SvgText {...text} x={126} y={76.5} textAnchor="middle">
            {lengthLabel}
          </SvgText>
        </DecorativeSvg>
      ) : null}
    </Box>
  );
}
