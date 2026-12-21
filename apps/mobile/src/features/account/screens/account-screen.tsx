import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import type { CompanyRole } from '@/shared/supabase/types';
import { Box } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { ProfileCard } from '../components/profile-card';

/**
 * The Perfil tab (S2, S6, L7): the profile card on top, then "Cerrar sesión".
 * `onBack` shows the back button, for an owner who came from the home's
 * initials while setting up the plant, with no tab bar to leave by.
 */
export function AccountScreen({
  displayName,
  companyName,
  role,
  onSignOut,
  onBack,
}: {
  displayName: string;
  companyName: string;
  role: CompanyRole;
  onSignOut: () => void;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader title={t('account.title')} onBack={onBack} />
      <ScrollView>
        <Box padding="l" gap="l">
          <ProfileCard
            displayName={displayName}
            companyName={companyName}
            roleLabel={t(`roles.${role}`)}
          />
          <Button
            variant="secondary"
            label={t('account.signOut')}
            onPress={onSignOut}
            testID="account-sign-out"
          />
        </Box>
      </ScrollView>
    </Box>
  );
}
