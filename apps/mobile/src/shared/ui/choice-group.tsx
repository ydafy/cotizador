import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

/** The artboard's `.opt` min-height: the 44 px touch target of ADR 0008. */
const MIN_TOUCH = 44;

export interface Choice<T extends string> {
  value: T;
  label: string;
}

/**
 * One choice among a few, as segmented options in rows of `columns` (the
 * artboard's `.opts`). Read as a radio group: each option says whether it is
 * chosen. `value` '' means none chosen yet. With `labelHidden`, only screen
 * readers read the label, as a selector at the top of a screen.
 */
export function ChoiceGroup<T extends string>({
  label,
  choices,
  value,
  onChange,
  columns = 3,
  hint,
  error,
  disabled = false,
  labelHidden = false,
  testID,
}: {
  label: string;
  choices: readonly Choice<T>[];
  value: T | '';
  onChange: (value: T) => void;
  columns?: number;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  labelHidden?: boolean;
  /** Each option gets `<testID>-<value>`, the id Maestro flows select it by. */
  testID?: string;
}) {
  const rows: Choice<T>[][] = [];
  for (let index = 0; index < choices.length; index += columns) {
    rows.push(choices.slice(index, index + columns));
  }
  return (
    <Box gap="xs">
      {labelHidden ? null : <Text variant="label">{label}</Text>}
      <Box gap="s" accessibilityRole="radiogroup" accessibilityLabel={label}>
        {rows.map((row) => (
          <Box key={row[0]?.value} flexDirection="row" gap="s">
            {row.map((choice) => {
              const selected = choice.value === value;
              return (
                <Box key={choice.value} flex={1}>
                  <Pressable
                    onPress={() => {
                      onChange(choice.value);
                    }}
                    disabled={disabled}
                    accessibilityRole="radio"
                    accessibilityLabel={choice.label}
                    accessibilityState={{ checked: selected, disabled }}
                    testID={testID ? `${testID}-${choice.value}` : undefined}
                  >
                    {({ pressed }) => (
                      <Sillar
                        chamfer="s"
                        edge={
                          selected
                            ? 'accentBorder'
                            : error
                              ? 'danger'
                              : 'border'
                        }
                        fill={
                          selected
                            ? 'accent'
                            : pressed
                              ? 'surfaceMuted'
                              : 'surface'
                        }
                        minHeight={MIN_TOUCH}
                        paddingHorizontal="s"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <Text
                          variant="label"
                          color={selected ? 'onAccent' : 'textPrimary'}
                          textAlign="center"
                        >
                          {choice.label}
                        </Text>
                      </Sillar>
                    )}
                  </Pressable>
                </Box>
              );
            })}
            {/* Empty cells keep the last row's options as wide as the others. */}
            {Array.from({ length: columns - row.length }, (_, index) => (
              <Box key={`empty-${index}`} flex={1} />
            ))}
          </Box>
        ))}
      </Box>
      {hint ? <Text variant="caption">{hint}</Text> : null}
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}
