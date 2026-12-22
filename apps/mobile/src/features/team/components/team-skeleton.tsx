import { Box } from '@/shared/theme/theme';
import { Skeleton, SkeletonBlock, SkeletonCard } from '@/shared/ui/skeleton';

const MEMBERS = ['first', 'second'] as const;

/** A member or invitation card: a name and two lines. */
function CardShape() {
  return (
    <SkeletonCard>
      <SkeletonBlock on="surface" width="50%" />
      <SkeletonBlock on="surface" height="caption" width="40%" />
      <SkeletonBlock on="surface" height="caption" width="25%" />
    </SkeletonCard>
  );
}

/**
 * The team while it loads (S13): the members and the invitations, each a
 * title over its cards.
 */
export function TeamSkeleton() {
  return (
    <Skeleton testID="team-loading">
      <Box gap="s">
        <SkeletonBlock height="title" width="35%" />
        {MEMBERS.map((member) => (
          <CardShape key={member} />
        ))}
      </Box>
      <Box gap="s">
        <SkeletonBlock height="title" width="45%" />
        <CardShape />
      </Box>
    </Skeleton>
  );
}
