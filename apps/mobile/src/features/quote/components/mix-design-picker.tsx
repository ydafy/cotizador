import { FlatList, Pressable, TextInput } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { BottomSheet } from '@/shared/ui/bottom-sheet';
import { Sillar } from '@/shared/ui/sillar';

import { CheckIcon, SearchIcon } from './quote-icons';

/** The artboard's `.item` min-height. */
const MIN_HEIGHT = 64;
const SEARCH_HEIGHT = 44;

export interface MixDesignItem {
  id: string;
  title: string;
  caption: string;
}

/**
 * The mix design picker (artboard 01's sheet): a search field and the list,
 * the chosen one marked. It shows the items it is given; the screen filters.
 */
export function MixDesignPicker({
  visible,
  title,
  closeLabel,
  onClose,
  searchLabel,
  searchPlaceholder,
  query,
  onQueryChange,
  items,
  selectedId,
  onSelect,
  emptyText,
  footnote,
}: {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  searchLabel: string;
  searchPlaceholder: string;
  query: string;
  onQueryChange: (query: string) => void;
  items: readonly MixDesignItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Shown when no item matches the search. */
  emptyText: string;
  footnote?: string;
}) {
  const theme = useAppTheme();
  const { color: _color, ...typography } = theme.textVariants.input;
  return (
    <BottomSheet
      visible={visible}
      title={title}
      closeLabel={closeLabel}
      onClose={onClose}
    >
      <Box
        flexDirection="row"
        alignItems="center"
        gap="s"
        backgroundColor="surface"
        borderColor="border"
        paddingHorizontal="m"
        minHeight={SEARCH_HEIGHT}
        style={{ borderWidth: theme.borderWidths.default }}
      >
        <SearchIcon color="textSecondary" />
        <TextInput
          value={query}
          onChangeText={onQueryChange}
          placeholder={searchPlaceholder}
          accessibilityLabel={searchLabel}
          autoCorrect={false}
          placeholderTextColor={theme.colors.textMuted}
          selectionColor={theme.colors.accent}
          cursorColor={theme.colors.accent}
          style={{
            ...typography,
            flex: 1,
            minWidth: 0,
            paddingVertical: 0,
            minHeight: SEARCH_HEIGHT - 2 * theme.borderWidths.default,
            color: theme.colors.textPrimary,
          }}
        />
      </Box>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ gap: theme.spacing.s }}
        ListEmptyComponent={<Text variant="body">{emptyText}</Text>}
        renderItem={({ item }) => {
          const selected = item.id === selectedId;
          return (
            <Pressable
              onPress={() => {
                onSelect(item.id);
              }}
              accessibilityRole="radio"
              accessibilityLabel={`${item.title}, ${item.caption}`}
              accessibilityState={{ checked: selected }}
            >
              {({ pressed }) => (
                <Sillar
                  chamfer="xl"
                  borderWidth={selected ? 'strong' : 'default'}
                  edge={selected ? 'accentBorder' : 'border'}
                  fill={pressed ? 'surfaceMuted' : 'surface'}
                  minHeight={MIN_HEIGHT}
                  padding="m"
                  flexDirection="row"
                  alignItems="center"
                  gap="m"
                >
                  <Box flex={1} gap="xs">
                    <Text variant="body" fontWeight="700">
                      {item.title}
                    </Text>
                    <Text variant="caption">{item.caption}</Text>
                  </Box>
                  {selected ? <CheckIcon color="accentText" /> : null}
                </Sillar>
              )}
            </Pressable>
          );
        }}
      />
      {footnote ? <Text variant="caption">{footnote}</Text> : null}
    </BottomSheet>
  );
}
