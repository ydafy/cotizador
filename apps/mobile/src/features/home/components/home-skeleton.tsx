import { Box } from '@/shared/theme/theme';
import {
  Skeleton,
  SkeletonBlock,
  SkeletonCard,
  SkeletonRows,
} from '@/shared/ui/skeleton';

/**
 * The home before its first read answers (S13): a greeting line, one large
 * block, and a few rows. It fits the setup card and the set-up home alike, so
 * an owner who finished setup never sees the setup card's shape on launch.
 */
export function HomeSkeleton() {
  return (
    <Skeleton testID="home-loading">
      <Box gap="xs">
        <SkeletonBlock height="figure" width="60%" />
        <SkeletonBlock height="caption" width="40%" />
      </Box>
      <SkeletonCard>
        <SkeletonBlock on="surface" height="caption" width="30%" />
        <SkeletonBlock on="surface" height="figure" width="70%" />
        <SkeletonBlock on="surface" height="caption" width="55%" />
      </SkeletonCard>
      <SkeletonRows />
    </Skeleton>
  );
}
