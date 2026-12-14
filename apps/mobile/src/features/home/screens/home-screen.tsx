import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import type { AppEnv } from '@/shared/env';
import { useEnv } from '@/shared/env-context';
import { Box, Text } from '@/shared/theme/theme';
import { AppHeader } from '@/shared/ui/app-header';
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

/** Placeholder home: the brand header and the build's environment. No product feature yet. */
export function HomeScreen() {
  const { t } = useTranslation();
  const { appEnv } = useEnv();
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader>
        <EnvBadge appEnv={appEnv} />
      </AppHeader>
      <Box padding="l" gap="s">
        <Text variant="title">{t('home.title')}</Text>
        <Text variant="body">{t('home.placeholder')}</Text>
      </Box>
    </Box>
  );
}
