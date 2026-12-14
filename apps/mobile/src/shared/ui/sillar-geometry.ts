/**
 * Geometry of the Sillar block (ADR 0008): the 8-point octagon of the
 * artboard's `.ch` clip-path, as an SVG path for react-native-svg.
 */

/**
 * How much a 45° chamfer shrinks per unit of inset, as in the artboard's
 * `--ci: calc(var(--c) - var(--bw) * .586)`. It keeps the inner cut parallel
 * to the outer one, so the edge has the same width along the diagonal.
 */
const INNER_CHAMFER_FACTOR = 0.586;

// Three decimals keep sub-pixel precision without float noise in the path.
const round = (value: number) => Math.round(value * 1000) / 1000;

const clampChamfer = (chamfer: number, width: number, height: number) =>
  Math.min(Math.max(chamfer, 0), Math.min(width, height) / 2);

/**
 * The SVG path of a `width` × `height` block with 45° corners of `chamfer`,
 * moved in by `inset` on every side with the inner chamfer
 * `chamfer - inset × 0.586`. Each chamfer is clamped to half the shorter side
 * of its own box. Returns '' when there is nothing to draw.
 */
export function chamferPath(
  width: number,
  height: number,
  chamfer: number,
  inset = 0,
): string {
  const innerWidth = width - inset * 2;
  const innerHeight = height - inset * 2;
  if (width <= 0 || height <= 0 || innerWidth <= 0 || innerHeight <= 0) {
    return '';
  }
  const outer = clampChamfer(chamfer, width, height);
  const c = round(
    clampChamfer(outer - inset * INNER_CHAMFER_FACTOR, innerWidth, innerHeight),
  );
  const left = round(inset);
  const top = round(inset);
  const right = round(width - inset);
  const bottom = round(height - inset);
  const points: [number, number][] = [
    [left + c, top],
    [right - c, top],
    [right, top + c],
    [right, bottom - c],
    [right - c, bottom],
    [left + c, bottom],
    [left, bottom - c],
    [left, top + c],
  ];
  return `${points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`)
    .join('')}Z`;
}
