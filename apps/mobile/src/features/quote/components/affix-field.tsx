import { useState, type Ref } from 'react';
import {
  TextInput,
  type KeyboardTypeOptions,
  type TextInputInstance,
} from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';

/** The artboard's input height; at least the 44 px touch target of ADR 0008. */
export const MIN_TOUCH_HEIGHT = 44;

/**
 * A square number field with its unit after the value (the artboard's
 * `.input` with `.affix`): m³, m, cm or km. The label can be hidden when the
 * section title already says it; screen readers still read it. Focus thickens
 * the edge; an error paints it danger and shows the message below, else the
 * hint shows there.
 */
export function AffixField({
  label,
  labelHidden = false,
  affix,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  invalid = false,
  keyboardType = 'decimal-pad',
  compact = false,
  inputRef,
  onFocus,
  testID,
}: {
  label: string;
  labelHidden?: boolean;
  affix: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  hint?: string | null;
  error?: string | null;
  /** Paints the edge danger with no message, when the message is shown elsewhere. */
  invalid?: boolean;
  keyboardType?: KeyboardTypeOptions;
  /** Narrow padding, for three fields in a row. */
  compact?: boolean;
  inputRef?: Ref<TextInputInstance>;
  /** Called after the field takes focus. */
  onFocus?: () => void;
  testID?: string;
}) {
  const theme = useAppTheme();
  const [focused, setFocused] = useState(false);
  const { color: _color, ...typography } = theme.textVariants.input;
  const edge = focused ? theme.borderWidths.focus : theme.borderWidths.default;
  let edgeColor = theme.colors.border;
  if (error || invalid) {
    edgeColor = theme.colors.danger;
  } else if (focused) {
    edgeColor = theme.colors.focus;
  }
  const padding = compact ? theme.spacing.s : theme.spacing.m;
  return (
    <Box gap="xs" flex={compact ? 1 : undefined}>
      {labelHidden ? null : <Text variant="label">{label}</Text>}
      <Box
        flexDirection="row"
        alignItems="center"
        gap="s"
        backgroundColor="surface"
        minHeight={MIN_TOUCH_HEIGHT}
        style={{
          borderColor: edgeColor,
          borderWidth: edge,
          // The thicker focus edge takes its width from the padding, so the text does not move.
          paddingHorizontal: padding - edge + theme.borderWidths.default,
        }}
      >
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          keyboardType={keyboardType}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
          }}
          placeholderTextColor={theme.colors.textMuted}
          selectionColor={theme.colors.accent}
          cursorColor={theme.colors.accent}
          style={{
            ...typography,
            flex: 1,
            minWidth: 0,
            paddingVertical: 0,
            minHeight: MIN_TOUCH_HEIGHT - 2 * edge,
            color: theme.colors.textPrimary,
          }}
        />
        <Text variant="body" color="textSecondary" accessible={false}>
          {affix}
        </Text>
      </Box>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {!error && hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </Box>
  );
}
