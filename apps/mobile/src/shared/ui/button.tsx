import { Pressable } from 'react-native';

import { Text } from '../theme/theme';

import { buttonLook, type ButtonVariant } from './button-look';
import { Sillar } from './sillar';

/** The artboard's `.btn` min-height; at least the 44 px touch target of ADR 0008. */
const MIN_TOUCH_HEIGHT = 48;

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
}) {
  return (
    // No android_ripple: it would draw square on a chamfered block, so the
    // press repaints the Sillar fill (ADR 0008).
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      {({ pressed }) => {
        const look = buttonLook(variant, { pressed, disabled });
        return (
          <Sillar
            chamfer={look.chamfer}
            borderWidth={look.borderWidth}
            edge={look.edge}
            fill={look.fill}
            minHeight={MIN_TOUCH_HEIGHT}
            paddingHorizontal="l"
            alignItems="center"
            justifyContent="center"
          >
            <Text variant="button" color={look.text}>
              {label}
            </Text>
          </Sillar>
        );
      }}
    </Pressable>
  );
}
