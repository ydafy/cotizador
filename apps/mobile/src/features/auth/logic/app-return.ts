/**
 * Whether an app state change means the user came back to the app. iOS reports
 * `inactive` for the notification shade and system dialogs, so only a trip
 * through `background` counts, also when it passes `inactive` on the way back.
 */
export const appReturn = (
  wasInBackground: boolean,
  state: string,
): { wasInBackground: boolean; returned: boolean } => ({
  wasInBackground:
    state === 'background' || (state !== 'active' && wasInBackground),
  returned: state === 'active' && wasInBackground,
});
