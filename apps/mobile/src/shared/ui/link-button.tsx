import { Pressable } from 'react-native';

import { Text } from '@/shared/theme/theme';

/** The 44 px touch target of ADR 0008. */
const MIN_TOUCH = 44;

/**
 * A text action inside a block, such as "Reintentar" or "Agregar precio"
 * (the artboard's `.link`): accent text, as tall as a touch target.
 */
export function LinkButton({
  label,
  onPress,
  accessibilityLabel,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  /** What a screen reader says when the label alone is not enough. */
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={{
        minHeight: MIN_TOUCH,
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text variant="label" color="accentText">
        {label}
      </Text>
    </Pressable>
  );
}
