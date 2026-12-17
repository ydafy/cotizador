import { useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { Box, Text, useAppTheme } from '../theme/theme';

/** The artboard's input height; at least the 44 px touch target of ADR 0008. */
const MIN_TOUCH_HEIGHT = 44;

/**
 * A labeled text field. Square, as DESIGN.md asks of fields: no chamfer and no
 * radius. Focus thickens the edge in the focus color; an error paints the edge
 * danger and shows the message below.
 */
export function TextField({
  label,
  error,
  onFocus,
  onBlur,
  ...input
}: Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  error?: string | null;
}) {
  const theme = useAppTheme();
  const [focused, setFocused] = useState(false);
  const { color: _color, ...typography } = theme.textVariants.input;
  const edge = focused ? theme.borderWidths.focus : theme.borderWidths.default;
  let edgeColor = theme.colors.border;
  if (error) {
    edgeColor = theme.colors.danger;
  } else if (focused) {
    edgeColor = theme.colors.focus;
  }
  return (
    <Box gap="xs">
      <Text variant="label">{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.accent}
        cursorColor={theme.colors.accent}
        style={{
          ...typography,
          color: theme.colors.textPrimary,
          backgroundColor: theme.colors.surface,
          borderColor: edgeColor,
          borderWidth: edge,
          borderRadius: theme.borderRadii.none,
          minHeight: MIN_TOUCH_HEIGHT,
          // The thicker focus edge takes its width from the padding, so the text does not move.
          paddingHorizontal:
            theme.spacing.m - edge + theme.borderWidths.default,
        }}
      />
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}
