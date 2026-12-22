import { Box } from '@/shared/theme/theme';
import { Skeleton, SkeletonBlock, SkeletonCard } from '@/shared/ui/skeleton';

const HISTORY_ROWS = ['first', 'second'] as const;

/**
 * One material while it loads (S13): its kind and unit lines, the current
 * price card, the "Agregar precio" button, and the history.
 */
export function MaterialSkeleton() {
  return (
    <Skeleton testID="material-loading">
      <Box gap="xs">
        <SkeletonBlock height="caption" width="70%" />
        <SkeletonBlock height="caption" width="45%" />
      </Box>
      <SkeletonCard>
        <SkeletonBlock on="surface" height="caption" width="35%" />
        <SkeletonBlock on="surface" height="figure" width="50%" />
        <SkeletonBlock on="surface" width="65%" />
      </SkeletonCard>
      <SkeletonBlock height="button" chamfer="m" />
      <Box gap="s">
        <SkeletonBlock height="title" width="40%" />
        {HISTORY_ROWS.map((row) => (
          <Box key={row} flexDirection="row" gap="l">
            <Box flex={1}>
              <SkeletonBlock width="50%" />
            </Box>
            <SkeletonBlock width={72} />
          </Box>
        ))}
      </Box>
    </Skeleton>
  );
}
