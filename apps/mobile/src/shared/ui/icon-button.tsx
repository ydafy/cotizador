import { Pressable } from 'react-native';

import type { ColorRole } from '@/shared/theme/tokens';

import { Icon, type IconName } from './icon';

/** The artboard's `.icon-btn`: the 44 px touch target of ADR 0008. */
const SIZE = 44;

/**
 * An icon alone as a button, such as the "×" that removes a line. The label
 * is what a screen reader says, such as "Quitar Agua".
 */
export function IconButton({
  icon,
  label,
  onPress,
  color = 'textSecondary',
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: ColorRole;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: SIZE,
        height: SIZE,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed || disabled ? 0.5 : 1,
      })}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
}
