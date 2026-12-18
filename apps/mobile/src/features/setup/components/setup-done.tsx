import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { LinkButton } from '@/shared/ui/link-button';
import { WarningLine } from '@/shared/ui/warning-line';

import type { SetupSummary } from '../logic/setup-progress';

import { SetupSteps } from './setup-steps';
import { SetupSummaryCard } from './setup-summary-card';

/**
 * "Configuración lista": what the owner saved, the prices still missing with
 * a way back to step 2, and the lists they use from now on.
 */
export function SetupDone({
  summary,
  onAddPrices,
  onOpenMaterials,
  onOpenMixDesigns,
  onHome,
}: {
  summary: SetupSummary;
  onAddPrices: () => void;
  onOpenMaterials: () => void;
  onOpenMixDesigns: () => void;
  onHome: () => void;
}) {
  const { t } = useTranslation();
  const missing = summary.withoutPriceCount;
  return (
    <ScrollView>
      <Box padding="l" gap="m">
        <SetupSteps view="done" summary={summary} />
        <Text variant="body">{t('setup.done.message')}</Text>
        <SetupSummaryCard summary={summary} />
        {missing > 0 ? (
          <Box gap="xs">
            <WarningLine
              label={
                missing === 1
                  ? t('setup.done.missingPricesOne')
                  : t('setup.done.missingPricesMany', { count: missing })
              }
            />
            <LinkButton
              label={t('setup.done.addPrices')}
              onPress={onAddPrices}
            />
          </Box>
        ) : null}
        <Button
          label={t('setup.done.openMaterials')}
          onPress={onOpenMaterials}
        />
        <Button
          label={t('setup.done.openMixDesigns')}
          onPress={onOpenMixDesigns}
        />
        <Button
          variant="secondary"
          label={t('setup.done.home')}
          onPress={onHome}
        />
      </Box>
    </ScrollView>
  );
}
