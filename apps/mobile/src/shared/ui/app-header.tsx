import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, Text, useAppTheme } from '../theme/theme';

/** The brand header: the header color and the app name. Children sit right of the name. */
export function AppHeader({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      backgroundColor="header"
      paddingHorizontal="l"
      paddingBottom="m"
      style={{ paddingTop: insets.top + theme.spacing.s }}
    >
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
      >
        <Text variant="brand" accessibilityRole="header">
          {t('app.name')}
        </Text>
        {children}
      </Box>
    </Box>
  );
}
