/**
 * What sits under the floating dock, and the gaps around it, in px. The dock
 * floats in the screen's frame, which ends at the top of a bar under it, such
 * as the tab bar, or at the bottom of the display when there is none.
 */
export interface DockSpacing {
  /** The safe area at the bottom of the display: the home indicator or the nav bar. */
  safeAreaBottom: number;
  /**
   * How far the screen ends above the bottom of the display: the height of a
   * bar under it, such as the tab bar, or 0 (`spaceBelowScreen`). The bar
   * already pads the safe area, so the dock adds only the part it leaves.
   */
  spaceBelow: number;
  /** The space between the dock and what sits under it. */
  gap: number;
  /** The least space between the dock and the bottom of the display. */
  minGap: number;
}

/** The distance from the bottom of the screen to the bottom of the dock. */
export function dockBottom({
  safeAreaBottom,
  spaceBelow,
  gap,
  minGap,
}: DockSpacing): number {
  if (spaceBelow > 0) {
    return Math.max(0, safeAreaBottom - spaceBelow) + gap;
  }
  return Math.max(safeAreaBottom + gap, minGap);
}

/**
 * How far a screen that starts at the top of the display ends above its
 * bottom: the height of the tab bar under it, or 0 when it reaches the bottom
 * or is not measured yet. A difference under a pixel is rounding, not a bar.
 */
export function spaceBelowScreen({
  frameHeight,
  screenHeight,
}: {
  /** The height of the display, as the safe area frame gives it. */
  frameHeight: number;
  /** The height of the screen's own frame, 0 until it is measured. */
  screenHeight: number;
}): number {
  if (screenHeight <= 0) {
    return 0;
  }
  const below = frameHeight - screenHeight;
  return below >= 1 ? below : 0;
}

/**
 * The distance from the bottom of the screen to the top of the dock: what the
 * scroll content leaves free at its end. Nothing until the dock is measured.
 */
export function dockClearance(dockHeight: number, bottom: number): number {
  return dockHeight > 0 ? dockHeight + bottom : 0;
}

/**
 * How much of the bottom of a scroll view the dock covers, in the screen's
 * frame, which ends at the tab bar when there is one. While the keyboard is
 * open the scroll view ends above it, so the dock covers less or nothing.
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
