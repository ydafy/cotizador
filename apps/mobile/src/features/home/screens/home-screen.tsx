import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import type { AppEnv } from '@/shared/env';
import { useEnv } from '@/shared/env-context';
import type { CompanyRole } from '@/shared/supabase/types';
import { Box, Text } from '@/shared/theme/theme';
import { AppHeader } from '@/shared/ui/app-header';
import { Button } from '@/shared/ui/button';
import { Pill } from '@/shared/ui/pill';

function EnvBadge({ appEnv }: { appEnv: AppEnv }) {
  const { t } = useTranslation();
  return (
    <Pill
      label={t(`env.${appEnv}`)}
      tone={appEnv === 'production' ? 'inverse' : 'warning'}
    />
  );
}

/**
 * Home, the Inicio tab: who is signed in, for which company and with which
 * role, and a new quote for every member the route passes `onNewQuote` to.
 * The route passes `ownerSection` (the owner's setup card and summary, S12)
 * only to an owner. The team, the catalog and the sign out are tabs (S6).
 */
export function HomeScreen({
  displayName,
  companyName,
  role,
  onNewQuote,
  ownerSection,
}: {
  displayName: string;
  companyName: string;
  role: CompanyRole;
  onNewQuote?: () => void;
  ownerSection?: ReactNode;
}) {
  const { t } = useTranslation();
  const { appEnv } = useEnv();
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader>
        <EnvBadge appEnv={appEnv} />
      </AppHeader>
      <ScrollView>
        <Box padding="l" gap="m">
          <Box gap="xs">
            <Text
              variant="title"
              accessibilityRole="header"
              testID="home-greeting"
            >
              {t('home.greeting', { name: displayName })}
            </Text>
            <Text variant="body" testID="home-company">
              {companyName}
            </Text>
            <Text variant="label">{t(`roles.${role}`)}</Text>
          </Box>
          {onNewQuote ? (
            <Button
              label={t('home.newQuote')}
              onPress={onNewQuote}
              testID="home-new-quote"
            />
          ) : null}
          {ownerSection}
        </Box>
      </ScrollView>
    </Box>
  );
}
