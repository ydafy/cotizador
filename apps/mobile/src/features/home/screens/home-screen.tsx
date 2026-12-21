import { typography } from '@cotizador/design-tokens';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView } from 'react-native';

import type { AppEnv } from '@/shared/env';
import { useEnv } from '@/shared/env-context';
import { initials } from '@/shared/initials';
import type { CompanyRole } from '@/shared/supabase/types';
import { Box, Text } from '@/shared/theme/theme';
import { ActionBlock } from '@/shared/ui/action-block';
import { AppHeader } from '@/shared/ui/app-header';
import { InitialsBlock } from '@/shared/ui/initials-block';
import { Pill } from '@/shared/ui/pill';

import { HomeSkeleton } from '../components/home-skeleton';

/** The 44 px touch target of ADR 0008, around the 32 px initials. */
const MIN_TOUCH = 44;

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
 * Home, the owner's Inicio tab. With `loading` (before the first read
 * answers) it shows only the neutral home skeleton (S13), which fits either
 * state. With `setup` (the owner setting up the plant, S4) it shows only that,
 * under "Hola, {nombre}", with the member's initials in the header opening the
 * profile, since the tab bar is hidden. Otherwise (S1): a short greeting with
 * the role and the company, the "Nueva cotización" block, and `children`, the
 * owner's sections.
 */
export function HomeScreen({
  displayName,
  companyName,
  role,
  onNewQuote,
  onOpenAccount,
  setup,
  loading = false,
  children,
}: {
  displayName: string;
  companyName: string;
  role: CompanyRole;
  onNewQuote: () => void;
  onOpenAccount: () => void;
  setup?: ReactNode;
  loading?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { appEnv } = useEnv();
  const greeting = t('home.greeting', { name: displayName });
  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader>
        <Box flexDirection="row" alignItems="center" gap="s">
          <EnvBadge appEnv={appEnv} />
          {setup && !loading ? (
            <Pressable
              onPress={onOpenAccount}
              accessibilityRole="button"
              accessibilityLabel={t('home.openAccount')}
              testID="home-account"
              style={({ pressed }) => ({
                minWidth: MIN_TOUCH,
                minHeight: MIN_TOUCH,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <InitialsBlock initials={initials(displayName)} size="header" />
            </Pressable>
          ) : null}
        </Box>
      </AppHeader>
      <ScrollView>
        {loading ? (
          <Box padding="l">
            <HomeSkeleton />
          </Box>
        ) : setup ? (
          <Box padding="l" gap="l">
            <Text variant="label" color="textMuted" testID="home-greeting">
              {greeting}
            </Text>
            {setup}
            <Text variant="caption" color="textMuted" textAlign="center">
              {t('home.setupLater')}
            </Text>
          </Box>
        ) : (
          <Box padding="l" gap="l">
            <Box gap="xs">
              {/* The theme has no heading variant; display in the heading token's size. */}
              <Text
                variant="display"
                fontSize={typography.heading.fontSize}
                lineHeight={typography.heading.lineHeight}
                accessibilityRole="header"
                testID="home-greeting"
              >
                {greeting}
              </Text>
              <Text variant="caption" color="textMuted" testID="home-company">
                {t('home.roleAtCompany', {
                  role: t(`roles.${role}`),
                  company: companyName,
                })}
              </Text>
            </Box>
            <ActionBlock
              kicker={t('home.newQuoteKicker')}
              title={t('home.newQuote')}
              caption={t('home.newQuoteCaption')}
              onPress={onNewQuote}
              testID="home-new-quote"
            />
            {children}
          </Box>
        )}
      </ScrollView>
    </Box>
  );
}
