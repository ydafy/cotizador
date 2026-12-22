import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from 'expo-router/js-tabs';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { Box, Text, useAppTheme } from '../theme/theme';
import type { ColorRole } from '../theme/tokens';
import { useKeyboardOpen } from '../use-keyboard-open';

import { Icon, type IconName } from './icon';
import { keyboardHidesTabBar } from './tab-bar-keyboard';

/** The 44 px touch target of ADR 0008. */
const MIN_TOUCH = 44;
const ICON_SIZE = 22;

const tabColor = (focused: boolean): ColorRole =>
  focused ? 'accentText' : 'textMuted';

/** A tab's `tabBarIcon`: the icon in the tab's color. */
export const tabIcon =
  (name: IconName): BottomTabNavigationOptions['tabBarIcon'] =>
  ({ focused }) => (
    <Icon name={name} color={tabColor(focused)} size={ICON_SIZE} />
  );

/**
 * The bottom tab bar (design/owner-home, S8): the surface color with a
 * divider on its top edge; a tab is `textMuted`, the current one `accentText`
 * under an `accent` bar. Each tab shows its screen's `title` and
 * `tabBarIcon`. The current screen's `tabBarStyle` `display: 'none'` hides it,
 * and so does the open keyboard on Android.
 */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const theme = useAppTheme();
  const keyboardOpen = useKeyboardOpen();
  const current = state.routes[state.index];
  const currentOptions = current ? descriptors[current.key]?.options : null;
  if (
    keyboardHidesTabBar(Platform.OS, keyboardOpen) ||
    StyleSheet.flatten(currentOptions?.tabBarStyle)?.display === 'none'
  ) {
    return null;
  }
  return (
    <Box
      flexDirection="row"
      backgroundColor="surface"
      borderTopColor="divider"
      accessibilityRole="tablist"
      style={{
        borderTopWidth: theme.borderWidths.default,
        paddingBottom: insets.bottom,
      }}
    >
      {state.routes.map((route, index) => {
        const options = descriptors[route.key]?.options;
        const focused = index === state.index;
        const label = options?.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            testID={options?.tabBarButtonTestID}
            style={{ flex: 1, minHeight: MIN_TOUCH }}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            }}
          >
            <Box
              alignItems="center"
              gap="xs"
              paddingVertical="s"
              style={{
                borderTopWidth: theme.borderWidths.focus,
                // An idle tab shows the divider through its bar.
                borderTopColor: focused ? theme.colors.accent : 'transparent',
                // The bar sits over the divider, as the artboard's `.tab.on`.
                marginTop: -theme.borderWidths.default,
              }}
            >
              {options?.tabBarIcon?.({
                focused,
                color: theme.colors[tabColor(focused)],
                size: ICON_SIZE,
              })}
              <Text variant="label" color={tabColor(focused)} numberOfLines={1}>
                {label}
              </Text>
            </Box>
          </Pressable>
        );
      })}
    </Box>
  );
}
