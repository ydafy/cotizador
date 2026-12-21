import { typography } from '@cotizador/design-tokens';
import type { Ref } from 'react';
import type { TextInputInstance } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { SlabDiagram } from '@/shared/ui/illustrations/slab-diagram';
import { Sillar } from '@/shared/ui/sillar';

import { AffixField } from './affix-field';
import { OptionGroup, type Option } from './option-group';

export interface SlabFieldView {
  label: string;
  affix: string;
  value: string;
  invalid: boolean;
  onChangeText: (text: string) => void;
  inputRef?: Ref<TextInputInstance>;
  onFocus?: () => void;
}

/**
 * The slab calculator (the artboard's `.calc`): length, width and thickness,
 * the exact volume, and the 0.5 m³ steps to quote (S4), under a diagram that
 * names each measure (T5). It shows what it is given and computes nothing.
 */
export function SlabCalculator<T extends string>({
  diagram,
  fields,
  errorLine,
  exactLabel,
  exactValue,
  stepLabel,
  steps,
  chosenStep,
  onChooseStep,
  stepHint,
}: {
  /** The words in the diagram and what a screen reader hears for it. */
  diagram: {
    lengthLabel: string;
    widthLabel: string;
    thicknessLabel: string;
    label: string;
  };
  fields: readonly SlabFieldView[];
  errorLine: string | null;
  exactLabel: string;
  /** The exact volume, or null until the three fields are valid. */
  exactValue: string | null;
  stepLabel: string;
  /** The steps to choose from, or null until there is an exact volume. */
  steps: readonly Option<T>[] | null;
  chosenStep: T | null;
  onChooseStep: (step: T) => void;
  stepHint: string | null;
}) {
  const theme = useAppTheme();
  return (
    <Sillar chamfer="xl" edge="divider" fill="surface" padding="m" gap="m">
      <SlabDiagram {...diagram} />
      <Box flexDirection="row" gap="s">
        {fields.map((field) => (
          <AffixField
            key={field.label}
            compact
            label={field.label}
            affix={field.affix}
            value={field.value}
            onChangeText={field.onChangeText}
            invalid={field.invalid}
            inputRef={field.inputRef}
            onFocus={field.onFocus}
          />
        ))}
      </Box>
      {errorLine ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {errorLine}
        </Text>
      ) : null}
      <Box
        flexDirection="row"
        alignItems="baseline"
        justifyContent="space-between"
        gap="s"
        paddingTop="s"
        borderTopColor="divider"
        style={{ borderTopWidth: theme.borderWidths.default }}
      >
        <Text variant="label">{exactLabel}</Text>
        <Text
          variant="title"
          fontSize={typography.heading.fontSize}
          lineHeight={typography.heading.lineHeight}
          style={{ fontVariant: ['tabular-nums', 'lining-nums'] }}
        >
          {exactValue ?? '—'}
        </Text>
      </Box>
      {steps ? (
        <Box gap="s">
          <Text variant="label">{stepLabel}</Text>
          <OptionGroup
            label={stepLabel}
            options={steps}
            value={chosenStep}
            onChange={onChooseStep}
          />
          {stepHint ? (
            <Text variant="caption" color="textMuted">
              {stepHint}
            </Text>
          ) : null}
        </Box>
      ) : null}
    </Sillar>
  );
}
