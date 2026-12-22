import { dockOverlap } from './dock-layout';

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

/** The quote's scroll view, its content, and the dock floating over it, in px. */
export interface ScrollLayout {
  /** The last known offset of the scroll view. */
  scrollY: number;
  /** The height of the content, without the space it leaves for the dock. */
  contentHeight: number;
  viewportHeight: number;
  /** Where the scroll view ends, from the top of the screen. */
  viewportBottom: number;
  screenHeight: number;
  /** The space the content leaves for the dock at its end, 0 while it is hidden. */
  dockSpace: number;
}

/**
 * The offset the scroll view reaches when asked for `y`: it stops at the start
 * and at the end of the content. At the end it may send no scroll event, so
 * the offset kept for the next reveal has to be this one.
 */
export function reachableOffset(
  y: number,
  {
    contentHeight,
    dockSpace,
    viewportHeight,
  }: Pick<ScrollLayout, 'contentHeight' | 'dockSpace' | 'viewportHeight'>,
): number {
  const end = Math.max(0, contentHeight + dockSpace - viewportHeight);
  return Math.min(Math.max(0, y), end);
}

/**
 * Where to scroll so that a field and a margin around it end above the
 * keyboard and the dock, or null when they already do or cannot get closer.
 */
export function revealOffset(
  field: FieldSpan,
  layout: ScrollLayout,
  margin: number,
): number | null {
  const scrollY = reachableOffset(layout.scrollY, layout);
  const y = scrollToReveal(
    field,
    {
      scrollY,
      height:
        layout.viewportHeight -
        dockOverlap({ ...layout, clearance: layout.dockSpace }),
    },
    margin,
  );
  if (y === null) {
    return null;
  }
  const target = reachableOffset(y, layout);
  return target === scrollY ? null : target;
}

/**
 * The same after the dock changes, but only for a field on screen: a field the
 * user scrolled away from keeps its focus on Android, and a dock that grows a
 * line must not pull the user back to it.
 */
export function revealFromDockOffset(
  field: FieldSpan,
  layout: ScrollLayout,
  margin: number,
): number | null {
  const top = reachableOffset(layout.scrollY, layout);
  const onScreen =
    field.bottom > top && field.top < top + layout.viewportHeight;
  return onScreen ? revealOffset(field, layout, margin) : null;
}
