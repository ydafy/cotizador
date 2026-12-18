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
}: {
  label: string;
  onPress: () => void;
  /** What a screen reader says when the label alone is not enough. */
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}
    >
      <Text variant="label" color="accentText">
        {label}
      </Text>
    </Pressable>
  );
}
