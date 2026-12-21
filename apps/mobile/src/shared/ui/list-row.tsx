import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { Box, Text } from '@/shared/theme/theme';
import { Pill } from '@/shared/ui/pill';
import { Sillar } from '@/shared/ui/sillar';

import { Icon } from './icon';

/** The artboard's `.item` min-height. */
const MIN_HEIGHT = 64;

/**
 * A row of a list that opens a detail: an optional leading icon, a bold
 * title, an optional caption, an optional trailing line (a price, or a
 * status), and a chevron. The whole row is one button, read as its title,
 * caption and `accessibilityHint`. A `badge`, such as "Nuevo" for the row
 * just saved (S9), sits after the title and edges the row in the accent.
 */
export function ListRow({
  leading,
  title,
  caption,
  trailing,
  badge,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  testID,
}: {
  /** Left of the title, such as a warning icon. */
  leading?: ReactNode;
  title: string;
  caption?: string;
  /** Below the caption, such as the current price or a status label. */
  trailing?: ReactNode;
  /** A short mark after the title; the caller says it in the label too. */
  badge?: string;
  /** What a screen reader says for the whole row. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      {({ pressed }) => (
        <Sillar
          chamfer="xl"
          edge={badge ? 'accentBorder' : 'border'}
          borderWidth={badge ? 'strong' : 'default'}
          fill={pressed ? 'surfaceMuted' : 'surface'}
          minHeight={MIN_HEIGHT}
          padding="m"
          flexDirection="row"
          alignItems="center"
          gap="m"
        >
          {leading}
          <Box flex={1} minWidth={0} gap="xs">
            {badge ? (
              <Box flexDirection="row" alignItems="center" gap="s">
                <Box flexShrink={1}>
                  <Text variant="body" fontWeight="700">
                    {title}
                  </Text>
                </Box>
                <Pill label={badge} size="compact" />
              </Box>
            ) : (
              <Text variant="body" fontWeight="700">
                {title}
              </Text>
            )}
            {caption ? <Text variant="caption">{caption}</Text> : null}
            {trailing}
          </Box>
          <Icon name="chevron" color="textSecondary" />
        </Sillar>
      )}
    </Pressable>
  );
}
