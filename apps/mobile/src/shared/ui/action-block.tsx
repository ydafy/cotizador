import { typography } from '@cotizador/design-tokens';
import { Pressable } from 'react-native';

import { Text } from '../theme/theme';

import { Sillar } from './sillar';

/**
 * The screen's main action as a large ink block (S1, the artboard's `.hero`):
 * a small kicker, the action in the heading size, and a caption that says
 * what it opens. Ink, not the accent, as every primary action (S8). The press
 * repaints the fill (ADR 0008); the muted lines turn `onAction` while
 * pressed, since `onInverseMuted` is under 4.5:1 on `actionPressed`. A screen
 * reader hears the title as the button and the caption as its hint.
 */
export function ActionBlock({
  kicker,
  title,
  caption,
  onPress,
  testID,
}: {
  kicker: string;
  title: string;
  caption: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={caption}
      testID={testID}
    >
      {({ pressed }) => {
        const muted = pressed ? 'onAction' : 'onInverseMuted';
        return (
          <Sillar
            chamfer="xl"
            edge={pressed ? 'actionPressed' : 'action'}
            fill={pressed ? 'actionPressed' : 'action'}
            paddingHorizontal="l"
            paddingVertical="l"
            gap="xs"
          >
            <Text
              variant="caption"
              fontWeight="600"
              color={muted}
              textTransform="uppercase"
            >
              {kicker}
            </Text>
            {/* The theme has no heading variant; display in the heading token's size. */}
            <Text
              variant="display"
              color="onAction"
              fontSize={typography.heading.fontSize}
              lineHeight={typography.heading.lineHeight}
            >
              {title}
            </Text>
            <Text variant="caption" color={muted}>
              {caption}
            </Text>
          </Sillar>
        );
      }}
    </Pressable>
  );
}
