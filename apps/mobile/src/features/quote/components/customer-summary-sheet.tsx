import { ScrollView } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { BottomSheet } from '@/shared/ui/bottom-sheet';
import { Button } from '@/shared/ui/button';
import { Sillar } from '@/shared/ui/sillar';

export interface CustomerSummaryRow {
  key: string;
  label: string;
  /** Null when the item is missing; the row shows `missingLabel`. */
  value: string | null;
  note: string | null;
}

/**
 * The summary the seller shows the customer (the artboard's recap sheet): what
 * was chosen and the total, which says "Precio pendiente" until a tariff
 * exists (S3). Not a required step: it closes back to the form.
 */
export function CustomerSummarySheet({
  visible,
  title,
  closeLabel,
  onClose,
  rows,
  missingLabel,
  totalLabel,
  priceText,
  priceHint,
  keepEditingLabel,
}: {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  rows: readonly CustomerSummaryRow[];
  missingLabel: string;
  totalLabel: string;
  priceText: string;
  priceHint: string;
  keepEditingLabel: string;
}) {
  const theme = useAppTheme();
  return (
    <BottomSheet
      visible={visible}
      title={title}
      closeLabel={closeLabel}
      onClose={onClose}
    >
      <ScrollView style={{ flexShrink: 1 }}>
        <Sillar chamfer="xl" edge="inverse" fill="inverse" padding="l" gap="m">
          <Box gap="s">
            {rows.map((row) => (
              <Box
                key={row.key}
                flexDirection="row"
                justifyContent="space-between"
                alignItems="baseline"
                gap="l"
                accessible
                accessibilityLabel={`${row.label}: ${row.value ?? missingLabel}${row.note ? ` ${row.note}` : ''}`}
              >
                <Text variant="caption" color="onInverseMuted">
                  {row.label}
                </Text>
                <Box flex={1} alignItems="flex-end">
                  <Text
                    variant="body"
                    fontWeight={row.value ? '600' : '400'}
                    color={row.value ? 'onInverse' : 'onInverseMuted'}
                    textAlign="right"
                  >
                    {row.value ?? missingLabel}
                  </Text>
                  {row.note ? (
                    <Text
                      variant="caption"
                      color="onInverseMuted"
                      textAlign="right"
                    >
                      {row.note}
                    </Text>
                  ) : null}
                </Box>
              </Box>
            ))}
          </Box>
          <Box
            borderTopColor="onInverseMuted"
            style={{ borderTopWidth: theme.borderWidths.default }}
          />
          <Box gap="xs">
            <Text variant="caption" color="onInverseMuted">
              {totalLabel}
            </Text>
            <Text variant="display" color="onInverseEmphasis">
              {priceText}
            </Text>
            <Text variant="caption" color="onInverseMuted">
              {priceHint}
            </Text>
          </Box>
        </Sillar>
      </ScrollView>
      <Button variant="secondary" label={keepEditingLabel} onPress={onClose} />
    </BottomSheet>
  );
}
