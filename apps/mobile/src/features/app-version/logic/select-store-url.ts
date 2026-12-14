import { z } from 'zod';

const storeUrl = z.url({ protocol: /^https$/ });

const extraSchema = z.object({
  storeUrls: z
    .object({ android: z.unknown(), ios: z.unknown() })
    .partial()
    .optional(),
});

/**
 * The store listing for the platform, from `expo.extra.storeUrls` in app.json.
 * Null when it is missing or not an https URL; the update screen then hides
 * its button instead of opening a broken link.
 */
export const selectStoreUrl = (
  extra: unknown,
  platform: string,
): string | null => {
  if (platform !== 'android' && platform !== 'ios') {
    return null;
  }
  const parsed = extraSchema.safeParse(extra ?? {});
  if (!parsed.success) {
    return null;
  }
  const url = storeUrl.safeParse(parsed.data.storeUrls?.[platform]);
  return url.success ? url.data : null;
};
