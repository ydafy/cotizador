import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { Box } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { ScreenHeader } from '@/shared/ui/screen-header';

/** The Cuenta tab (S6): for now, only "Cerrar sesión". */
export function AccountScreen({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useTranslation();
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader title={t('account.title')} />
      <Box padding="l" gap="m">
        <Button
          variant="secondary"
          label={t('account.signOut')}
          onPress={onSignOut}
          testID="account-sign-out"
        />
      </Box>
    </Box>
  );
}
