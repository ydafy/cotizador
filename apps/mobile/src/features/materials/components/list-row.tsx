import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Sillar } from '@/shared/ui/sillar';

import { Icon } from './icons';

/** The artboard's `.item` min-height. */
const MIN_HEIGHT = 64;

/**
 * A row of a list that opens a detail: a bold title, an optional caption, an
 * optional trailing line (a price, or a status), and a chevron. The whole row
 * is one button, read as its title, caption and `accessibilityHint`.
 */
export function ListRow({
  title,
  caption,
  trailing,
  accessibilityLabel,
  onPress,
  testID,
}: {
  title: string;
  caption?: string;
  /** Below the caption, such as the current price or a status label. */
  trailing?: ReactNode;
  /** What a screen reader says for the whole row. */
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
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
          <Box flex={1} minWidth={0} gap="xs">
            <Text variant="body" fontWeight="700">
              {title}
            </Text>
            {caption ? <Text variant="caption">{caption}</Text> : null}
            {trailing}
          </Box>
          <Icon name="chevron" color="textSecondary" />
        </Sillar>
      )}
    </Pressable>
  );
}
