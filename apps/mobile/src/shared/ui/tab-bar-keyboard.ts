/**
 * Whether the open keyboard hides the tab bar (#182). Android resizes the
 * window, which would leave the bar on top of the keyboard; on iOS the
 * keyboard covers the bar.
 */
export const keyboardHidesTabBar = (
  os: string,
  keyboardOpen: boolean,
): boolean => os === 'android' && keyboardOpen;
