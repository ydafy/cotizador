import { Box } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';
import { Skeleton, SkeletonBlock } from '@/shared/ui/skeleton';

import { SETUP_STEPS } from '../logic/setup-progress';

/**
 * The home's "Configura tu planta" card before the first answer (S13): its
 * title, the two-tone description, the three steps and the button.
 */
export function SetupCardSkeleton() {
  return (
    <Skeleton testID="home-loading">
      <Sillar
        chamfer="xl"
        edge="divider"
        fill="surface"
        paddingHorizontal="l"
        paddingVertical="l"
        gap="l"
      >
        <SkeletonBlock on="surface" height="figure" width="70%" />
        <Box gap="xs">
          <SkeletonBlock on="surface" />
          <SkeletonBlock on="surface" width="80%" />
        </Box>
        <Box gap="s">
          {SETUP_STEPS.map((step) => (
            <Box key={step} flexDirection="row" alignItems="center" gap="m">
              <SkeletonBlock on="surface" height="figure" width={28} />
              <Box flex={1} gap="xs">
                <SkeletonBlock on="surface" width="45%" />
                <SkeletonBlock on="surface" height="caption" width="30%" />
              </Box>
            </Box>
          ))}
        </Box>
        <SkeletonBlock on="surface" height="button" chamfer="m" />
      </Sillar>
    </Skeleton>
  );
}
