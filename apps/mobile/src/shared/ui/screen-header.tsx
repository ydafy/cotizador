import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Box, Text, useAppTheme } from '../theme/theme';

/** The artboard's `.hdr-btn`: the 44 px touch target of ADR 0008. */
const MIN_TOUCH = 44;
/** The artboard's `.hdr` row height. */
const ROW_HEIGHT = 48;
/** Each side slot is as wide as the artboard's 80 px columns, so the title stays centered. */
const SIDE_WIDTH = 80;
const ICON_SIZE = 22;

// The artboard's `#i-back`, `#i-plus` and `#i-more` symbols, on a 20 × 20
// grid. A line is stroked; the three dots of "more" are filled circles.
const ICON_PATHS = {
  back: { d: 'M13 4l-6 6 6 6', filled: false },
  plus: { d: 'M10 3v14M3 10h14', filled: false },
  more: {
    d: 'M2.2 10a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM8.2 10a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM14.2 10a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0Z',
    filled: true,
  },
} as const;

export type ScreenHeaderIcon = keyof typeof ICON_PATHS;

/**
 * An icon button for a header slot, in the header text color. The label is
 * what a screen reader says, such as "Regresar", "Agregar insumo" or "Más
 * acciones".
 */
export function ScreenHeaderButton({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: ScreenHeaderIcon;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        minWidth: MIN_TOUCH,
        minHeight: MIN_TOUCH,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 20 20">
        {ICON_PATHS[icon].filled ? (
          <Path d={ICON_PATHS[icon].d} fill={theme.colors.onHeader} />
        ) : (
          <Path
            d={ICON_PATHS[icon].d}
            fill="none"
            stroke={theme.colors.onHeader}
            strokeWidth={2}
          />
        )}
      </Svg>
    </Pressable>
  );
}

/**
 * The header of a screen inside the app (S12): the header color under the
 * status bar, a left slot with an optional back button, the title centered on
 * one line and cut with an ellipsis, and a right slot for one contextual
 * action. The side slots have the same width, so the title stays centered
 * whatever each side holds.
 */
export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  /** Shows the back button, "Regresar"; without it the left slot stays empty. */
  onBack?: () => void;
  right?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Box
      backgroundColor="header"
      paddingHorizontal="xs"
      paddingBottom="xs"
      style={{ paddingTop: insets.top }}
    >
      <Box flexDirection="row" alignItems="center" minHeight={ROW_HEIGHT}>
        <Box width={SIDE_WIDTH} flexDirection="row" justifyContent="flex-start">
          {onBack ? (
            <ScreenHeaderButton
              icon="back"
              label={t('screenHeader.back')}
              onPress={onBack}
            />
          ) : null}
        </Box>
        <Box flex={1} minWidth={0}>
          <Text
            variant="title"
            color="onHeader"
            textAlign="center"
            numberOfLines={1}
            ellipsizeMode="tail"
            accessibilityRole="header"
            style={{ marginHorizontal: theme.spacing.xs }}
          >
            {title}
          </Text>
        </Box>
        <Box width={SIDE_WIDTH} flexDirection="row" justifyContent="flex-end">
          {right}
        </Box>
      </Box>
    </Box>
  );
}
