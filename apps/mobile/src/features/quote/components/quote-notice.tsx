import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { ErrorIcon, WarningIcon } from './quote-icons';

/** The touch target of the text action (ADR 0008). */
const MIN_TOUCH = 44;

/**
 * A notice inside a section (the artboard's `.notice`): a warning, such as no
 * mix designs yet, or a danger with a text action, such as a failed load with
 * "Reintentar".
 */
export function QuoteNotice({
  tone,
  title,
  message,
  actionLabel,
  onAction,
}: {
  tone: 'warning' | 'danger';
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Sillar
      chamfer="m"
      borderWidth="strong"
      edge={tone}
      fill="surface"
      padding="m"
      flexDirection="row"
      gap="s"
      alignItems="flex-start"
      accessibilityLiveRegion="polite"
    >
      {tone === 'danger' ? (
        <ErrorIcon color="danger" size={20} />
      ) : (
        <WarningIcon color="warning" size={20} />
      )}
      <Box flex={1} gap="xs">
        <Text variant="body" fontWeight="700" color={tone}>
          {title}
        </Text>
        <Text variant="body">{message}</Text>
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}
          >
            <Text
              variant="body"
              fontWeight="700"
              color="accentText"
              textDecorationLine="underline"
            >
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </Box>
    </Sillar>
  );
}
