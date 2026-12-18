import { useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';

/** The artboard's `.input` height; at least the 44 px touch target of ADR 0008. */
const MIN_TOUCH_HEIGHT = 44;

/**
 * A labeled field for a number with its unit beside it, such as "$ … MXN" or
 * "… kg/m³" (the artboard's `.input .affix`). It looks like the shared
 * TextField: square, a thicker focus edge, and a danger edge with the message
 * below on an error. A hint sits under the field.
 */
export function UnitField({
  label,
  prefix,
  suffix,
  hint,
  error,
  onFocus,
  onBlur,
  ...input
}: Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  prefix?: string;
  suffix?: string;
  hint?: string;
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
      <Box
        flexDirection="row"
        alignItems="center"
        gap="s"
        style={{
          backgroundColor: theme.colors.surface,
          borderColor: edgeColor,
          borderWidth: edge,
          minHeight: MIN_TOUCH_HEIGHT,
          // The thicker focus edge takes its width from the padding, so the text does not move.
          paddingHorizontal:
            theme.spacing.m - edge + theme.borderWidths.default,
        }}
      >
        {prefix ? (
          <Text variant="body" color="textSecondary">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          {...input}
          accessibilityLabel={suffix ? `${label}, ${suffix}` : label}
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
            flex: 1,
            minWidth: 0,
            minHeight: MIN_TOUCH_HEIGHT - 2 * edge,
            color: theme.colors.textPrimary,
            padding: 0,
          }}
        />
        {suffix ? (
          <Text variant="body" color="textSecondary">
            {suffix}
          </Text>
        ) : null}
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
