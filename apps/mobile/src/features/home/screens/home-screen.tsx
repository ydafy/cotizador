import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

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
 * Home: who is signed in, for which company and with which role, and a new
 * quote for every member the route passes `onNewQuote` to. The route passes
 * `onOpenTeam`, `onOpenMaterials`, `onOpenMixDesigns`, and `ownerSection`
 * only to an owner, so a seller never sees those entries.
 */
export function HomeScreen({
  displayName,
  companyName,
  role,
  onNewQuote,
  onOpenTeam,
  onOpenMaterials,
  onOpenMixDesigns,
  onSignOut,
}: {
  displayName: string;
  companyName: string;
  role: CompanyRole;
  onNewQuote?: () => void;
  onOpenTeam?: () => void;
  onOpenMaterials?: () => void;
  onOpenMixDesigns?: () => void;
  onSignOut: () => void;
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
        {onOpenTeam ? (
          <Button label={t('home.team')} onPress={onOpenTeam} />
        ) : null}
        {onOpenMaterials ? (
          <Box gap="xs">
            <Button
              label={t('home.materials')}
              onPress={onOpenMaterials}
              testID="home-materials"
            />
            <Text variant="caption">{t('home.materialsHint')}</Text>
          </Box>
        ) : null}
        {onOpenMixDesigns ? (
          <Box gap="xs">
            <Button
              label={t('home.mixDesigns')}
              onPress={onOpenMixDesigns}
              testID="home-mix-designs"
            />
            <Text variant="caption">{t('home.mixDesignsHint')}</Text>
          </Box>
        ) : null}
        <Button
          variant="secondary"
          label={t('home.signOut')}
          onPress={onSignOut}
        />
      </Box>
    </Box>
  );
}
