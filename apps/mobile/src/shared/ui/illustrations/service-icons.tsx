import { strokeUnits } from './line-art';
import { DecorativeSvg, LinePath, lineWidths } from './line-path';

// Option A of `design/illustrations/04-iconos-servicios.html`: 24 px line
// icons for the services and the distance. The accent draws what names the
// thing, so it follows each company (ADR 0006); ink draws the rest. They do
// not change with a switch: the switch alone says if a service is on.
// Decorative: the row text already names each one.

const VIEW = 24;
const VIEW_BOX = `0 0 ${VIEW} ${VIEW}`;

type Props = { size?: number };

/** A circle as a path, so it takes the theme colors through `LinePath`. */
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;

/** Bombeo: the pump's boom, in the accent, over its truck. */
export function PumpingIcon({ size = VIEW }: Props) {
  const w = lineWidths(size, VIEW);
  return (
    <DecorativeSvg width={size} height={size} viewBox={VIEW_BOX}>
      <LinePath d="M2 17H15V14H2Z" color="textSecondary" width={w.line} />
      <LinePath
        d="M15 17H21V14L18.5 11H15Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath d="M4 14V12H7V14" color="textSecondary" width={w.line} />
      <LinePath
        d={circle(5.5, 18.5, 2)}
        color="textSecondary"
        fill="surface"
        width={w.line}
      />
      <LinePath
        d={circle(17.5, 18.5, 2)}
        color="textSecondary"
        fill="surface"
        width={w.line}
      />
      <LinePath d="M5.5 12L9 4L19 6.5V9.5" color="accent" width={w.line} />
    </DecorativeSvg>
  );
}

/** Fibra: loose strands, in the accent, inside a chamfered block. */
export function FiberIcon({ size = VIEW }: Props) {
  const w = lineWidths(size, VIEW);
  return (
    <DecorativeSvg width={size} height={size} viewBox={VIEW_BOX}>
      <LinePath
        d="M7 3H17L20 6V18L17 21H7L4 18V6Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M7.5 9L11 7.5M13 9.5L16.5 7.5M10 12L14 12.8M8 14.5L11.5 16.5M13.5 16L16.5 13.5"
        color="accent"
        width={w.line}
      />
    </DecorativeSvg>
  );
}

/** Impermeabilizante: a drop bounces off the accent layer above the slab. */
export function WaterproofingIcon({ size = VIEW }: Props) {
  const w = lineWidths(size, VIEW);
  return (
    <DecorativeSvg width={size} height={size} viewBox={VIEW_BOX}>
      <LinePath
        d="M12 3C10.5 5.5 8 8.2 8 10.8A4 4 0 0 0 16 10.8C16 8.2 13.5 5.5 12 3Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M3 16.5H21M6 14L4.5 12.5M18 14L19.5 12.5"
        color="accent"
        width={w.line}
      />
      <LinePath d="M3 18.75H21V21H3Z" color="textSecondary" width={w.line} />
    </DecorativeSvg>
  );
}

/** Distancia a la obra: from the plant's silo to the site's pin. */
export function DistanceIcon({ size = VIEW }: Props) {
  const w = lineWidths(size, VIEW);
  // The artboard's 2 px dash and gap, kept in px at any size.
  const dash = strokeUnits(2, size, VIEW);
  return (
    <DecorativeSvg width={size} height={size} viewBox={VIEW_BOX}>
      <LinePath d="M2 20.5H22" color="textMuted" width={w.guide} />
      <LinePath
        d="M3 8L4.5 6H7.5L9 8V20.5H3Z"
        color="textSecondary"
        width={w.line}
      />
      <LinePath
        d="M9 18H12.5C15 18 16.5 16 17 13"
        color="accent"
        width={w.line}
        dash={[dash, dash]}
      />
      <LinePath
        d="M17 13C17 13 20.5 9.8 20.5 7A3.5 3.5 0 0 0 13.5 7C13.5 9.8 17 13 17 13Z"
        color="accent"
        width={w.line}
      />
      <LinePath d={circle(17, 7, 1.2)} color="accent" width={w.line} />
    </DecorativeSvg>
  );
}
