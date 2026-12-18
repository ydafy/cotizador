import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { StepIndicator } from '@/shared/ui/step-indicator';

import {
  SETUP_STEPS,
  stepMarks,
  stepNumber,
  type SetupSummary,
  type SetupView,
} from '../logic/setup-progress';

/**
 * Where the owner is in "Configura tu planta": "Paso N de 3" (or
 * "Configuración lista") over the three steps, the one on screen filled and
 * each one whose data is there checked.
 */
export function SetupSteps({
  view,
  summary,
}: {
  view: SetupView;
  summary: SetupSummary;
}) {
  const { t } = useTranslation();
  const marks = stepMarks(summary, view);
  const heading =
    view === 'done'
      ? t('setup.done.title')
      : t('setup.stepOf', { step: stepNumber(view) });
  return (
    <Box gap="s">
      <Text variant="label" accessibilityRole="header">
        {heading}
      </Text>
      <StepIndicator
        accessibilityLabel={
          view === 'done'
            ? t('setup.done.title')
            : t('setup.stepOfNamed', {
                step: stepNumber(view),
                name: t(`setup.steps.${view}`),
              })
        }
        steps={SETUP_STEPS.map((step) => ({
          label: t('setup.stepLabel', {
            step: stepNumber(step),
            name: t(`setup.steps.${step}`),
          }),
          mark: marks[step],
        }))}
      />
    </Box>
  );
}
