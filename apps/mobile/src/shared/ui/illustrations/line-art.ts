/**
 * The rules of the line illustrations (`design/illustrations/01-linea.html`):
 * pure, so a test can run them without a device.
 */

/**
 * The stroke width, in viewBox units, that paints `px` pixels when a drawing
 * `viewBoxWidth` units wide renders `renderedWidth` pixels wide. A line keeps
 * its weight in sun at any size. Before the width is known, the units are px.
 */
export function strokeUnits(
  px: number,
  renderedWidth: number,
  viewBoxWidth: number,
): number {
  if (renderedWidth <= 0) {
    return px;
  }
  return (px * viewBoxWidth) / renderedWidth;
}

/**
 * The height of a drawing that fits in `spare` pixels: its own height when it
 * fits, the whole pixels left while they reach `min`, and 0 (hidden) below
 * that, so the drawing never pushes a field under the keyboard.
 */
export function fitHeight({
  natural,
  spare,
  min,
}: {
  natural: number;
  spare: number;
  min: number;
}): number {
  if (spare >= natural) {
    return natural;
  }
  return spare >= min ? Math.floor(spare) : 0;
}

/**
 * The pixels left for a drawing above a form, so that the form ends above the
 * keyboard: from where the drawing starts to the keyboard, without the form,
 * the `gap` between both, and the `margin` over the keyboard. Unlimited while
 * the keyboard is closed. Both tops are measured from the top of the screen.
 */
export function spaceAboveKeyboard({
  keyboardTop,
  drawingTop,
  formHeight,
  gap,
  margin,
}: {
  /** Null while the keyboard is closed. */
  keyboardTop: number | null;
  drawingTop: number;
  formHeight: number;
  gap: number;
  margin: number;
}): number {
  return keyboardTop === null
    ? Infinity
    : keyboardTop - margin - drawingTop - gap - formHeight;
}
