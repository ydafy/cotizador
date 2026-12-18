import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';

import { Button } from './button';
import { Sillar } from './sillar';

/** The artboard's `.item` min-height, above the 44 px touch target of ADR 0008. */
const MIN_HEIGHT = 52;
/** The artboard's scrim: the inverse color at 60 %. */
const SCRIM_OPACITY = 0.6;
/** The sheet never covers the whole screen, so the scrim stays visible. */
const MAX_SHEET_HEIGHT = '75%';

/** A question the sheet asks before it runs an action, such as "¿Archivar esta mezcla?". */
export interface ActionConfirmation {
  title: string;
  message: string;
  confirmLabel: string;
}

export interface ActionMenuItem {
  key: string;
  label: string;
  /** A second line, such as a material's kind. */
  caption?: string;
  /** `danger` for an action that takes something away, such as "Archivar". */
  tone?: 'default' | 'danger';
  /** Asked in the same sheet before the action runs; cancel is the way out. */
  confirm?: ActionConfirmation;
  onPress: () => void;
}

/**
 * A bottom sheet with a list of actions (the artboard's `.sheet`), such as
 * the "⋯" menu of a header or a list to pick from. An action with `confirm`
 * asks first in the same sheet, with the consequence and a cancel button, so
 * no second dialog opens over a closing one. Tapping the scrim, cancel or the
 * back button closes it without acting.
 */
export function ActionMenu({
  visible,
  title,
  items,
  cancelLabel,
  onClose,
  emptyMessage,
}: {
  visible: boolean;
  title: string;
  items: readonly ActionMenuItem[];
  cancelLabel: string;
  onClose: () => void;
  /** Shown instead of the list when there is nothing to choose. */
  emptyMessage?: string;
}) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const [asking, setAsking] = useState<ActionMenuItem | null>(null);

  const close = () => {
    setAsking(null);
    onClose();
  };
  const choose = (item: ActionMenuItem) => {
    if (item.confirm) {
      setAsking(item);
      return;
    }
    close();
    item.onPress();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      <Box flex={1} justifyContent="flex-end">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
        >
          <Box
            flex={1}
            backgroundColor="inverse"
            style={{ opacity: SCRIM_OPACITY }}
          />
        </Pressable>
        <Sillar
          chamfer="l"
          edge="border"
          borderWidth="strong"
          fill="surface"
          accessibilityViewIsModal
          style={{ maxHeight: MAX_SHEET_HEIGHT }}
        >
          <Box
            flexShrink={1}
            paddingHorizontal="l"
            paddingTop="m"
            gap="m"
            style={{ paddingBottom: insets.bottom + theme.spacing.l }}
          >
            {asking?.confirm ? (
              <>
                <Text variant="title" accessibilityRole="header">
                  {asking.confirm.title}
                </Text>
                <Text variant="body">{asking.confirm.message}</Text>
                <Button
                  label={asking.confirm.confirmLabel}
                  onPress={() => {
                    close();
                    asking.onPress();
                  }}
                />
              </>
            ) : (
              <>
                <Text variant="title" accessibilityRole="header">
                  {title}
                </Text>
                {items.length === 0 && emptyMessage ? (
                  <Text variant="body">{emptyMessage}</Text>
                ) : (
                  <ScrollView style={{ flexShrink: 1 }}>
                    {items.map((item, index) => (
                      <Pressable
                        key={item.key}
                        onPress={() => {
                          choose(item);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={
                          item.caption
                            ? `${item.label}, ${item.caption}`
                            : item.label
                        }
                      >
                        {({ pressed }) => (
                          <Box
                            minHeight={MIN_HEIGHT}
                            justifyContent="center"
                            paddingHorizontal="s"
                            backgroundColor={
                              pressed ? 'surfaceMuted' : 'surface'
                            }
                            borderTopColor="divider"
                            borderTopWidth={
                              index === 0 ? 0 : theme.borderWidths.default
                            }
                          >
                            <Text
                              variant="body"
                              fontWeight="700"
                              color={
                                item.tone === 'danger'
                                  ? 'danger'
                                  : 'textPrimary'
                              }
                            >
                              {item.label}
                            </Text>
                            {item.caption ? (
                              <Text variant="caption">{item.caption}</Text>
                            ) : null}
                          </Box>
                        )}
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </>
            )}
            <Button variant="secondary" label={cancelLabel} onPress={close} />
          </Box>
        </Sillar>
      </Box>
    </Modal>
  );
}
