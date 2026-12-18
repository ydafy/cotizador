import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { Icon } from './icons';

/** The 44 px touch target of ADR 0008, for the notice's text action. */
const MIN_TOUCH = 44;

/**
 * A notice above the content (the artboard's `.notice.danger`): what failed in
 * bold, what to do below, and an optional text action such as "Reintentar".
 * Screen readers hear it as soon as it appears.
 */
export function Notice({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Sillar
      chamfer="m"
      borderWidth="strong"
      edge="danger"
      fill="surface"
      padding="m"
      flexDirection="row"
      gap="s"
      alignItems="flex-start"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Icon name="error" color="danger" size={20} />
      <Box flex={1} minWidth={0} gap="xs">
        <Text variant="body" fontWeight="700" color="danger">
          {title}
        </Text>
        {message ? <Text variant="caption">{message}</Text> : null}
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}
          >
            <Text variant="label" color="accentText">
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </Box>
    </Sillar>
  );
}
