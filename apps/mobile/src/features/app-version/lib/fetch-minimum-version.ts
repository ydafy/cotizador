import type { MinimumVersionFetcher } from '../logic/resolve-version-gate';

/**
 * The server source of the minimum supported version. No source exists yet, so
 * the app has no minimum and every version runs. When the database stores the
 * minimum per platform, this function reads it and returns the value for
 * `Platform.OS`; nothing else changes.
 */
export const fetchMinimumVersion: MinimumVersionFetcher = async () => null;
