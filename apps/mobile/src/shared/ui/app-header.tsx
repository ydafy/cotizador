import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, Text, useAppTheme } from '../theme/theme';

const STRIPE_SEGMENTS = 24;

/** The brand header: safety yellow, the app name, and a hazard stripe. Children sit right of the name. */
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
      {/* Hazard stripe: the one decorative element of the brand. */}
      <Box
        flexDirection="row"
        marginTop="m"
        height={6}
        overflow="hidden"
        borderRadius="s"
      >
        {Array.from({ length: STRIPE_SEGMENTS }, (_, index) => (
          <Box
            key={index}
            flex={1}
            backgroundColor={index % 2 === 0 ? 'onHeader' : 'header'}
          />
        ))}
      </Box>
    </Box>
  );
}
