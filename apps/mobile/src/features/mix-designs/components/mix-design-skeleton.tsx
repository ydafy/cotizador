import { Box } from '@/shared/theme/theme';
import { Skeleton, SkeletonBlock } from '@/shared/ui/skeleton';

const FACTS = ['strength', 'slump', 'maxAggregateSize'] as const;
const LINES = ['first', 'second', 'third'] as const;

/**
 * One mix design while it loads (S13): its three facts side by side, the
 * lines with a material and a quantity each, and the edit button.
 */
export function MixDesignSkeleton() {
  return (
    <Skeleton testID="mix-design-loading">
      <Box flexDirection="row" gap="s">
        {FACTS.map((fact) => (
          <Box key={fact} flex={1} gap="xs">
            <SkeletonBlock height="caption" width="60%" />
            <SkeletonBlock height="title" width="80%" />
          </Box>
        ))}
      </Box>
      <Box gap="s">
        <SkeletonBlock height="caption" width="30%" />
        {LINES.map((line) => (
          <Box key={line} flexDirection="row" gap="l">
            <Box flex={1}>
              <SkeletonBlock width="60%" />
            </Box>
            <SkeletonBlock width={64} />
          </Box>
        ))}
      </Box>
      <SkeletonBlock height="button" chamfer="m" />
    </Skeleton>
  );
}
