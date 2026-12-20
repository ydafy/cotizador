import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

/** The artboard's `.opt` min-height: the 44 px touch target of ADR 0008. */
const MIN_TOUCH = 44;

export interface Option<T extends string> {
  value: T;
  label: string;
}

/**
 * Two or three options side by side, one chosen (the artboard's `.opts`):
 * the volume mode and the 0.5 m³ step. Read as a radio group. Not the shared
 * `ChoiceGroup`, which always shows its label: the artboard shows none above
 * the volume mode, so here only screen readers read it.
 */
export function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What the group chooses, for screen readers. */
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <Box
      flexDirection="row"
      gap="s"
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Box key={option.value} flex={1}>
            <Pressable
              onPress={() => {
                onChange(option.value);
              }}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
            >
              <Sillar
                chamfer="s"
                edge={selected ? 'accentBorder' : 'border'}
                fill={selected ? 'accent' : 'surface'}
                minHeight={MIN_TOUCH}
                paddingHorizontal="s"
                alignItems="center"
                justifyContent="center"
              >
                <Text
                  variant="label"
                  color={selected ? 'onAccent' : 'textPrimary'}
                >
                  {option.label}
                </Text>
              </Sillar>
            </Pressable>
          </Box>
        );
      })}
    </Box>
  );
}
