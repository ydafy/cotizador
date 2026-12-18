import { Constants } from '@cotizador/db-types';
import { z } from 'zod';

import type { AppSupabaseClient } from '@/shared/supabase/types';

const PLATFORMS = Constants.public.Enums.app_platform;

// The row of public.app_versions, only the column the app reads.
const appVersionRow = z.object({ min_version: z.string().nullable() });

const isAppPlatform = (
  platform: string,
): platform is (typeof PLATFORMS)[number] =>
  (PLATFORMS as readonly string[]).includes(platform);

/**
 * The minimum supported version for `platform` (`Platform.OS`) from
 * public.app_versions, or null when the row sets none or the platform has no
 * row. Other platforms, such as web, have no minimum and send no request. Any
 * error throws; the gate reports it and lets the app run (resolveVersionGate).
 * It imports nothing from React Native, so Bun tests run it.
 */
export const fetchMinimumVersion = async (
  client: AppSupabaseClient,
  platform: string,
): Promise<string | null> => {
  if (!isAppPlatform(platform)) {
    return null;
  }
  const { data, error } = await client
    .from('app_versions')
    .select('min_version')
    .eq('platform', platform)
    .maybeSingle();
  if (error) {
    throw new Error(
      `Could not read the minimum app version: ${error.message}`,
      {
        cause: error,
      },
    );
  }
  if (data === null) {
    return null;
  }
  return appVersionRow.parse(data).min_version;
};
