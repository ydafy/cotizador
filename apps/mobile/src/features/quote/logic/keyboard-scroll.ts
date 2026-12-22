/** The vertical span of a field, in the scroll content's coordinates. */
export interface FieldSpan {
  top: number;
  bottom: number;
}

/** The part of a scroll view the user sees: its offset and height. */
export interface ScrollViewport {
  scrollY: number;
  height: number;
}

/**
 * Where to scroll so that a field and a margin around it fit in the visible
 * part of a scroll view, such as the part above the keyboard, or null when
 * they already fit. A field taller than the visible part keeps its top in
 * view.
 */
export function scrollToReveal(
  field: FieldSpan,
  viewport: ScrollViewport,
  margin: number,
): number | null {
  if (viewport.height <= 0) {
    return null;
  }
  const top = Math.max(0, field.top - margin);
  const bottom = field.bottom + margin;
  if (top < viewport.scrollY) {
    return top;
  }
  if (bottom > viewport.scrollY + viewport.height) {
    return Math.min(top, bottom - viewport.height);
  }
  return null;
}
