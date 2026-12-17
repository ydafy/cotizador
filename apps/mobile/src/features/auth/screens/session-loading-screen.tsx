import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { Box, useAppTheme } from '@/shared/theme/theme';

/** While the stored session or the membership is being read. */
export function SessionLoadingScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  return (
    <Box
      flex={1}
      backgroundColor="background"
      alignItems="center"
      justifyContent="center"
    >
      <ActivityIndicator
        size="large"
        color={theme.colors.accent}
        accessibilityLabel={t('auth.loading')}
      />
    </Box>
  );
}
