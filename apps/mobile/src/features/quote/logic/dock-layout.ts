/** What sits under the floating dock, and the gaps around it, in px. */
export interface DockSpacing {
  /** The safe area under the content: the home indicator or the nav bar. */
  safeAreaBottom: number;
  /**
   * The height of a bar under the dock, such as a future tab bar, or 0. A
   * bar already covers the safe area, so it replaces it.
   */
  bottomOffset: number;
  /** The space between the dock and what sits under it. */
  gap: number;
  /** The least space between the dock and the bottom of the screen. */
  minGap: number;
}

/** The distance from the bottom of the screen to the bottom of the dock. */
export function dockBottom({
  safeAreaBottom,
  bottomOffset,
  gap,
  minGap,
}: DockSpacing): number {
  const below = bottomOffset > 0 ? bottomOffset : safeAreaBottom;
  return Math.max(below + gap, minGap);
}

/**
 * The distance from the bottom of the screen to the top of the dock: what the
 * scroll content leaves free at its end. Nothing until the dock is measured.
 */
export function dockClearance(dockHeight: number, bottom: number): number {
  return dockHeight > 0 ? dockHeight + bottom : 0;
}

/**
 * How much of the bottom of a scroll view the dock covers. While the keyboard
 * is open the scroll view ends above it, so the dock covers less or nothing.
 */
export function dockOverlap({
  viewportBottom,
  screenHeight,
  clearance,
}: {
  /** Where the scroll view ends, from the top of the screen. */
  viewportBottom: number;
  screenHeight: number;
  /** 0 while the dock is hidden. */
  clearance: number;
}): number {
  if (clearance <= 0) {
    return 0;
  }
  return Math.max(0, viewportBottom - (screenHeight - clearance));
}
