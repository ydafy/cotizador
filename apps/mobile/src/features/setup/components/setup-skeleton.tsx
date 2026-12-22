import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, useAppTheme } from '@/shared/theme/theme';
import { FormSkeleton, ListShape, SkeletonBlock } from '@/shared/ui/skeleton';

import { SETUP_STEPS } from '../logic/setup-progress';

/**
 * The wizard's dock (FormFooter) as blocks: its labels name the step, which is
 * not known yet. The skeleton above already says "Cargando".
 */
function DockShape() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      flexDirection="row"
      gap="s"
      borderTopColor="divider"
      paddingHorizontal="l"
      paddingTop="m"
      style={{
        borderTopWidth: theme.borderWidths.default,
        paddingBottom: insets.bottom + theme.spacing.l,
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Box flex={1}>
        <SkeletonBlock height="button" chamfer="l" />
      </Box>
      <Box flex={2}>
        <SkeletonBlock height="button" chamfer="l" />
      </Box>
    </Box>
  );
}

/**
 * "Configura tu planta" until the data says which step it opens at (S13): what
 * every step has, which is the step line and the three steps, the title and
 * its intro, the list, and the dock.
 */
export function SetupSkeleton() {
  return (
    <FormSkeleton testID="setup-loading" dock=<DockShape />>
      <Box gap="s">
        <SkeletonBlock height="caption" width="25%" />
        <Box flexDirection="row" gap="xs">
          {SETUP_STEPS.map((step) => (
            <Box key={step} flex={1}>
              <SkeletonBlock height="field" />
            </Box>
          ))}
        </Box>
        <SkeletonBlock height="title" width="40%" />
        <SkeletonBlock height="caption" width="95%" />
        <SkeletonBlock height="caption" width="65%" />
      </Box>
      <ListShape />
    </FormSkeleton>
  );
}
