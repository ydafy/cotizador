import { typography } from '@cotizador/design-tokens';
import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { Sillar } from '@/shared/ui/sillar';
import { TwoToneText } from '@/shared/ui/two-tone-text';

import type { SetupStep, SetupSummary } from '../logic/setup-progress';

import { SetupStepList } from './setup-step-list';

/**
 * The home's "Configura tu planta" card while the owner sets up the plant
 * (S4, the artboard's `.setup`): what to do, in two tones (S3), the three
 * steps with the one the data is at marked, and one button that opens the
 * wizard there.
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
  return (
    <Sillar
      chamfer="xl"
      edge="divider"
      fill="surface"
      paddingHorizontal="l"
      paddingVertical="l"
      gap="l"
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
      <TwoToneText
        lead={t('setup.card.leadIn')}
        rest={t('setup.card.leadRest')}
      />
      <SetupStepList current={step} summary={summary} />
      <Button
        label={t(`setup.card.continue.${step}`)}
        onPress={onOpen}
        testID="home-setup"
      />
    </Sillar>
  );
}
