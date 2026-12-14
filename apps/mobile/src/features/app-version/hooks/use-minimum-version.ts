import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';

import {
  resolveVersionGate,
  type MinimumVersionFetcher,
  type VersionGate,
} from '../logic/resolve-version-gate';

/**
 * Checks the installed version against the minimum from `fetchMinimum` once per
 * mount. Null while checking: the app keeps running meanwhile, and a failed
 * check is reported and lets the app run (fail open).
 */
export function useMinimumVersion(
  fetchMinimum: MinimumVersionFetcher,
): VersionGate | null {
  const [gate, setGate] = useState<VersionGate | null>(null);

  useEffect(() => {
    let active = true;
    void resolveVersionGate(Constants.expoConfig?.version, fetchMinimum).then(
      (result) => {
        if (!active) {
          return;
        }
        if (result.status === 'supported' && result.error !== undefined) {
          Sentry.captureException(result.error);
        }
        setGate(result);
      },
    );
    return () => {
      active = false;
    };
  }, [fetchMinimum]);

  return gate;
}
