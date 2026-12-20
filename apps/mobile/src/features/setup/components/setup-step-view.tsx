import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { FormFooter } from '@/shared/ui/form-footer';

import {
  previousStep,
  type SetupStep,
  type SetupSummary,
} from '../logic/setup-progress';

import { SetupSteps } from './setup-steps';

/**
 * One step of the wizard: where the owner is, what goes here, its list, and
 * the footer with "Salir" or "Atrás" and "Siguiente", which says why it
 * waits while it is disabled.
 */
export function SetupStepView({
  step,
  intro,
  summary,
  list,
  ready,
  onBack,
  onNext,
}: {
  step: SetupStep;
  intro: string;
  summary: SetupSummary;
  list: ReactNode;
  ready: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Box flex={1} testID={`setup-step-${step}`}>
      <Box paddingHorizontal="l" paddingTop="l" gap="s">
        <SetupSteps view={step} summary={summary} />
        <Text variant="title" accessibilityRole="header">
          {t(`setup.intro.${step}.title`)}
        </Text>
        <Text variant="caption">{intro}</Text>
      </Box>
      <Box flex={1}>{list}</Box>
      {ready ? null : (
        <Box paddingHorizontal="l" paddingBottom="s">
          <Text variant="caption" accessibilityLiveRegion="polite">
            {t(`setup.waiting.${step}`)}
          </Text>
        </Box>
      )}
      <FormFooter
        cancelLabel={
          previousStep(step) === null ? t('setup.exit') : t('setup.back')
        }
        submitLabel={t(`setup.next.${step}`)}
        onCancel={onBack}
        onSubmit={onNext}
        submitDisabled={!ready}
        cancelTestID="setup-back"
        submitTestID="setup-next"
      />
    </Box>
  );
}
