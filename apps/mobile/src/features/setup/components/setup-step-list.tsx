import { typography } from '@cotizador/design-tokens';
import { useTranslation } from 'react-i18next';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Icon } from '@/shared/ui/icon';
import { Sillar } from '@/shared/ui/sillar';

import { stepDetail } from '../logic/setup-card';
import {
  SETUP_STEPS,
  stepMarks,
  stepNumber,
  type SetupStep,
  type SetupSummary,
} from '../logic/setup-progress';

/** The artboard's `.num` square. */
const NUMBER_SIDE = 28;

/**
 * The three steps of the setup card, one per row (S4, the artboard's
 * `.steps`): a finished one with a check and muted, the current one edged in
 * the accent with its number in the accent, and a pending one plain. Each row
 * says how far its data is ("12 capturados", "Faltan 2 insumos"), so the state
 * is not only color.
 */
export function SetupStepList({
  current,
  summary,
}: {
  current: SetupStep;
  summary: SetupSummary;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const marks = stepMarks(summary, current);
  return (
    <Box gap="s">
      {SETUP_STEPS.map((step) => {
        const mark = marks[step];
        const detail = stepDetail(step, summary);
        const detailText = t(`setup.card.detail.${detail.key}`, {
          count: detail.count,
        });
        const name = t(`setup.steps.${step}`);
        return (
          <Sillar
            key={step}
            chamfer="m"
            borderWidth="strong"
            edge={mark === 'current' ? 'accentBorder' : 'background'}
            fill="background"
            paddingHorizontal="m"
            paddingVertical="s"
            flexDirection="row"
            alignItems="center"
            gap="m"
            accessible
            accessibilityLabel={t('setup.card.stepLabel', {
              step: stepNumber(step),
              name,
              mark: t(`setup.card.mark.${mark}`),
              detail: detailText,
            })}
            testID={`home-setup-step-${step}`}
          >
            <Box
              width={NUMBER_SIDE}
              height={NUMBER_SIDE}
              alignItems="center"
              justifyContent="center"
              borderWidth={theme.borderWidths.strong}
              borderColor={
                mark === 'current'
                  ? 'accentBorder'
                  : mark === 'done'
                    ? 'divider'
                    : 'border'
              }
              backgroundColor={mark === 'done' ? 'surfaceMuted' : undefined}
            >
              {mark === 'done' ? (
                <Icon name="check" color="success" size={16} />
              ) : (
                // The number in the slab face at the label token's size.
                <Text
                  variant="title"
                  fontSize={typography.label.fontSize}
                  lineHeight={typography.label.lineHeight}
                  color={mark === 'current' ? 'accentText' : 'textSecondary'}
                >
                  {stepNumber(step)}
                </Text>
              )}
            </Box>
            <Box flex={1} minWidth={0}>
              <Text
                variant="label"
                color={mark === 'done' ? 'textMuted' : 'textPrimary'}
              >
                {name}
              </Text>
              <Text variant="caption" color="textMuted">
                {detailText}
              </Text>
            </Box>
          </Sillar>
        );
      })}
    </Box>
  );
}
