import { Circle } from 'react-native-svg';

import { useAppTheme } from '@/shared/theme/theme';

import { DecorativeSvg, LinePath, lineWidths } from './line-path';

const VIEW_W = 340;
const VIEW_H = 166;

/** The height the drawing takes at `width`, before any fitting. */
export const plantHeightAt = (width: number) => (width * VIEW_H) / VIEW_W;

/**
 * The welcome of the sign-in screen (the artboard's `.signin-fig`): the
 * plant's silo and tower, its conveyor, and a mixer truck, in line. The
 * accent draws the silo and the drum, so it follows the company's color.
 * It is drawn `height` tall, centered in `maxWidth`. Decorative.
 */
export function PlantIllustration({
  height,
  maxWidth,
}: {
  height: number;
  maxWidth: number;
}) {
  const { colors } = useAppTheme();
  const width = Math.min(maxWidth, (height * VIEW_W) / VIEW_H);
  const w = lineWidths(width, VIEW_W);
  const wheel = (cx: number) => (
    <Circle
      cx={cx}
      cy={146}
      r={8}
      fill={colors.background}
      stroke={colors.textSecondary}
      strokeWidth={w.line}
    />
  );
  return (
    <DecorativeSvg
      width={width}
      height={plantHeightAt(width)}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
    >
      <LinePath d="M12 154H328" color="textMuted" width={w.line} />
      {/* The silo. */}
      <LinePath
        d="M30 30L36 22H60L66 30V100L52 116H44L30 100Z"
        color="accent"
        width={w.line}
      />
      <LinePath d="M34 104V154M62 104V154" color="accent" width={w.line} />
      <LinePath
        d="M34 128L62 154M62 128L34 154M30 44H66"
        color="textMuted"
        width={w.guide}
      />
      {/* The tower. */}
      <LinePath
        d="M80 54H144V60H80ZM84 60H140V154H84Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M96 72H104L106 74V82L104 84H96L94 82V74ZM120 72H128L130 74V82L128 84H120L118 82V74ZM104 154V124H120V154"
        color="textSecondary"
        width={w.guide}
      />
      {/* The conveyor. */}
      <LinePath
        d="M140 70L196 136M146 66L202 132"
        color="textMuted"
        width={w.line}
      />
      <LinePath d="M180 118V154" color="textMuted" width={w.guide} />
      {/* The mixer truck: drum, chute, chassis and cab. */}
      <LinePath
        d="M212 100H262L276 114V124L264 136H214L204 126V110Z"
        color="accent"
        width={w.line}
      />
      <LinePath
        d="M228 101L240 135M246 101L258 135"
        color="accent"
        width={w.guide}
      />
      <LinePath d="M204 120L194 128" color="accent" width={w.line} />
      <LinePath d="M196 140H320" color="textSecondary" width={w.line} />
      <LinePath
        d="M284 108H306L318 122V140H284Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M290 114H303L310 122H290Z"
        color="textSecondary"
        width={w.guide}
      />
      {wheel(222)}
      {wheel(262)}
      {wheel(304)}
    </DecorativeSvg>
  );
}
