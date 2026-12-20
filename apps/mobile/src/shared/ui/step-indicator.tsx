import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { Icon } from './icon';

/** A step that is finished (with a check), the one on screen, or one still to do. */
export type StepIndicatorMark = 'done' | 'current' | 'pending';

export interface IndicatorStep {
  /** Such as "1 · Insumos". */
  label: string;
  mark: StepIndicatorMark;
}

/**
 * The steps of a wizard side by side (the artboard's `.steps`): the current
 * one filled in the accent color, a finished one with a check, so the state
 * is not only color, and a pending one muted. Screen readers hear the row as
 * one line, `accessibilityLabel`, such as "Paso 2 de 3, Precios".
 */
export function StepIndicator({
  steps,
  accessibilityLabel,
}: {
  steps: readonly IndicatorStep[];
  accessibilityLabel: string;
}) {
  return (
    <Box
      flexDirection="row"
      gap="xs"
      accessible
      accessibilityLabel={accessibilityLabel}
    >
      {steps.map((step) => {
        const current = step.mark === 'current';
        return (
          <Sillar
            key={step.label}
            flex={1}
            minWidth={0}
            chamfer="s"
            edge={current ? 'accentBorder' : 'divider'}
            fill={
              current
                ? 'accent'
                : step.mark === 'done'
                  ? 'surface'
                  : 'surfaceMuted'
            }
            paddingHorizontal="s"
            paddingVertical="s"
            flexDirection="row"
            alignItems="center"
            justifyContent="center"
            gap="xs"
          >
            {step.mark === 'done' ? (
              <Icon name="check" color="success" size={14} />
            ) : null}
            <Text
              variant="label"
              numberOfLines={1}
              color={
                current
                  ? 'onAccent'
                  : step.mark === 'done'
                    ? 'textPrimary'
                    : 'textMuted'
              }
            >
              {step.label}
            </Text>
          </Sillar>
        );
      })}
    </Box>
  );
}
