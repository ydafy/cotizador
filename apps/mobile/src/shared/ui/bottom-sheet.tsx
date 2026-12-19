import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Box, Text, useAppTheme } from '../theme/theme';

import { Sillar } from './sillar';

/** The sheet takes at most this share of the screen height. */
const MAX_HEIGHT_SHARE = 0.85;
/** The artboard's scrim: the inverse color at 60%. */
const SCRIM_OPACITY = 0.6;
const ICON = 18;
const TOUCH = 44;

/**
 * A modal sheet at the bottom of the screen (the artboard's `.scrim.bottom`
 * and `.sheet`): a title, a close button, and the content below. Tapping the
 * scrim, the close button or the system back closes it. It draws a Sillar
 * block, so no shadow and no rounded corners.
 */
export function BottomSheet({
  visible,
  title,
  closeLabel,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  /** What the close button says to a screen reader. */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Box flex={1} justifyContent="flex-end">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        >
          <Box flex={1} backgroundColor="inverse" opacity={SCRIM_OPACITY} />
        </Pressable>
        <Sillar
          chamfer="xl"
          borderWidth="strong"
          edge="border"
          fill="surface"
          paddingHorizontal="l"
          paddingTop="s"
          gap="m"
          style={{
            maxHeight: height * MAX_HEIGHT_SHARE,
            paddingBottom: insets.bottom + theme.spacing.l,
          }}
          accessibilityViewIsModal
        >
          <Box
            width={40}
            height={4}
            backgroundColor="border"
            alignSelf="center"
          />
          <Box flexDirection="row" alignItems="center" gap="s">
            <Box flex={1}>
              <Text variant="title" accessibilityRole="header">
                {title}
              </Text>
            </Box>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              style={{
                width: TOUCH,
                height: TOUCH,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Svg width={ICON} height={ICON} viewBox="0 0 20 20">
                <Path
                  d="M4.5 4.5l11 11M15.5 4.5l-11 11"
                  stroke={theme.colors.textSecondary}
                  strokeWidth={2}
                />
              </Svg>
            </Pressable>
          </Box>
          {children}
        </Sillar>
      </Box>
    </Modal>
  );
}
