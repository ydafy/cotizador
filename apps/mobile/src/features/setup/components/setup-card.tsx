import { typography } from '@cotizador/design-tokens';
import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { Sillar } from '@/shared/ui/sillar';

import type { SetupStep, SetupSummary } from '../logic/setup-progress';

import { SetupSteps } from './setup-steps';

/**
 * The home's "Configura tu planta" card while the setup is not complete
 * (S12): the step the data is at, what is missing, and the button that opens
 * the wizard there.
 */
export function SetupCard({
  step,
  summary,
  onOpen,
}: {
  step: SetupStep;
  summary: SetupSummary;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const missing =
    step === 'prices'
      ? summary.withoutPriceCount === 1
        ? t('setup.card.missing.pricesOne')
        : t('setup.card.missing.pricesMany', {
            count: summary.withoutPriceCount,
          })
      : t(`setup.card.missing.${step}`);
  return (
    <Sillar
      chamfer="xl"
      borderWidth="strong"
      edge="accentBorder"
      fill="surface"
      padding="m"
      gap="m"
    >
      {/* The theme has no heading variant; display in the heading token's size. */}
      <Text
        variant="display"
        fontSize={typography.heading.fontSize}
        lineHeight={typography.heading.lineHeight}
        accessibilityRole="header"
      >
        {t('setup.title')}
      </Text>
      <Text variant="body">{missing}</Text>
      <SetupSteps view={step} summary={summary} />
      <Button
        label={
          summary.materialCount === 0
            ? t('setup.card.start')
            : t('setup.card.resume')
        }
        onPress={onOpen}
        testID="home-setup"
      />
      <Text variant="caption">{t('setup.card.ownerOnly')}</Text>
    </Sillar>
  );
}
