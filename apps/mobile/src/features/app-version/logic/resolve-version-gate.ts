import { isVersionSupported } from './is-version-supported';

/**
 * Returns the minimum supported version for this platform, or null when none is
 * configured. The server source is injected, so this logic does not depend on it.
 */
export type MinimumVersionFetcher = () => Promise<string | null>;

export type VersionGate =
  | { status: 'supported'; error?: unknown }
  | { status: 'update-required'; error?: undefined };

/**
 * Decides whether the installed version may keep running. Fails open: when the
 * minimum cannot be read or a version is invalid, the app keeps working and the
 * error is returned for reporting, so an outage never locks sellers out.
 */
export const resolveVersionGate = async (
  current: string | undefined,
  fetchMinimum: MinimumVersionFetcher,
): Promise<VersionGate> => {
  try {
    const minimum = await fetchMinimum();
    if (minimum === null) {
      return { status: 'supported' };
    }
    if (current === undefined) {
      throw new RangeError('The app has no version');
    }
    return isVersionSupported(current, minimum)
      ? { status: 'supported' }
      : { status: 'update-required' };
  } catch (error) {
    return { status: 'supported', error };
  }
};
