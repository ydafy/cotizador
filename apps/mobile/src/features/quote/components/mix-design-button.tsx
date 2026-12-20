import type { Ref } from 'react';
import { Pressable, type HostInstance } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Icon } from '@/shared/ui/icon';
import { Sillar } from '@/shared/ui/sillar';

/** The artboard's `.item` min-height. */
const MIN_HEIGHT = 64;

/**
 * The chosen mix design, or the prompt to choose one (the artboard's
 * `.item`). Tapping it opens the picker.
 */
export function MixDesignButton({
  title,
  caption,
  accessibilityLabel,
  onPress,
  buttonRef,
}: {
  title: string;
  caption: string;
  accessibilityLabel: string;
  onPress: () => void;
  buttonRef?: Ref<HostInstance>;
}) {
  return (
    <Pressable
      ref={buttonRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {({ pressed }) => (
        <Sillar
          chamfer="xl"
          edge="border"
          fill={pressed ? 'surfaceMuted' : 'surface'}
          minHeight={MIN_HEIGHT}
          padding="m"
          flexDirection="row"
          alignItems="center"
          gap="m"
        >
          <Box flex={1} gap="xs">
            <Text variant="body" fontWeight="700">
              {title}
            </Text>
            <Text variant="caption">{caption}</Text>
          </Box>
          <Icon name="chevron" color="textSecondary" />
        </Sillar>
      )}
    </Pressable>
  );
}
