import { DecorativeSvg, LinePath, lineWidths } from './line-path';

// The artboard's empty and error catalog drawings (`.state-fig`), 200 × 120.
const VIEW_W = 200;
const VIEW_H = 120;
const VIEW_BOX = `0 0 ${VIEW_W} ${VIEW_H}`;
/** Smaller than the artboard's 200 px, so the section's message stays the focus. */
const DEFAULT_WIDTH = 160;

type Props = { width?: number };

/** A blank list of mix designs: the owner has not added any yet. Decorative. */
export function EmptyCatalogIllustration({ width = DEFAULT_WIDTH }: Props) {
  const w = lineWidths(width, VIEW_W);
  const row = (y: number, end: number) => (
    <>
      <LinePath
        d={`M74 ${y - 5}H80L82 ${y - 3}V${y + 3}L80 ${y + 5}H74L72 ${y + 3}V${y - 3}Z`}
        color="accent"
        width={w.line}
      />
      <LinePath
        d={`M88 ${y}H${end}`}
        color="textMuted"
        width={w.line}
        dash={[4, 3]}
      />
    </>
  );
  return (
    <DecorativeSvg
      width={width}
      height={(width * VIEW_H) / VIEW_W}
      viewBox={VIEW_BOX}
    >
      <LinePath d="M30 112H170" color="border" width={w.guide} />
      <LinePath
        d="M60 14H124L140 30V106H60Z"
        color="textSecondary"
        fill="surface"
        width={w.line}
      />
      <LinePath d="M124 14V30H140" color="textSecondary" width={w.line} />
      {row(47, 128)}
      {row(67, 128)}
      {row(87, 120)}
    </DecorativeSvg>
  );
}

/**
 * An unplugged cable with sparks: the catalog did not load. Neutral on
 * purpose, so the red title is the only alarm. Decorative.
 */
export function CatalogErrorIllustration({ width = DEFAULT_WIDTH }: Props) {
  const w = lineWidths(width, VIEW_W);
  return (
    <DecorativeSvg
      width={width}
      height={(width * VIEW_H) / VIEW_W}
      viewBox={VIEW_BOX}
    >
      <LinePath d="M20 104H180" color="border" width={w.guide} />
      <LinePath
        d="M20 70C40 70 50 76 66 76H84"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M87 64H97L100 67V83L97 86H87L84 83V67Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M100 70H108M100 80H108"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M125 62H137L140 65V85L137 88H125L122 85V65Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M127 70H131M127 80H131"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M140 75H152C164 75 170 68 182 68"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M111 58L108 52M115 56V48M119 58L122 52M111 92L108 98M115 94V102M119 92L122 98"
        color="accent"
        width={w.line}
      />
    </DecorativeSvg>
  );
}
