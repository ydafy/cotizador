/**
 * The id of the element that takes the focus when the owner comes back to a
 * page: the one that led to the page before it, when it is still there, or the
 * heading.
 */
export const returnFocusId = (openerId: string, headingId: string): string =>
  document.getElementById(openerId) ? openerId : headingId;
