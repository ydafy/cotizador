import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useSupabase } from '@/shared/supabase/supabase-context';
import type { AppSupabaseClient } from '@/shared/supabase/types';

import {
  resolveVersionGate,
  type VersionGate,
} from '../logic/resolve-version-gate';

/** Reads the minimum supported version of `platform`, or null for none. */
export type PlatformMinimumFetcher = (
  client: AppSupabaseClient,
  platform: string,
) => Promise<string | null>;

/**
 * Checks the installed version against the minimum that `fetchMinimum` reads
 * for `Platform.OS`, once per Supabase client: an offline start replaces the
 * client, so the check runs again when the network returns. Null while
 * checking: the app keeps running meanwhile, and a failed check is reported and
 * lets the app run (fail open); the same failure is reported once. Render it inside SupabaseProvider.
 */
export function useMinimumVersion(
  fetchMinimum: PlatformMinimumFetcher,
): VersionGate | null {
  const client = useSupabase();
  const [gate, setGate] = useState<VersionGate | null>(null);
  const reported = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void resolveVersionGate(Constants.expoConfig?.version, () =>
      fetchMinimum(client, Platform.OS),
    ).then((result) => {
      if (!active) {
        return;
      }
      const error = result.status === 'supported' ? result.error : undefined;
      const failure = error instanceof Error ? error.message : String(error);
      if (error !== undefined && failure !== reported.current) {
        reported.current = failure;
        Sentry.captureException(error);
      }
      setGate(result);
    });
    return () => {
      active = false;
    };
  }, [client, fetchMinimum]);

  return gate;
}
