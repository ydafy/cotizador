import type { MixDesignLineItem } from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { LinkButton } from '@/shared/ui/link-button';
import { WarningLine } from '@/shared/ui/warning-line';

import { useMixDesignLabels } from '../hooks/use-mix-design-labels';

/**
 * A recipe's lines (the artboard's `.tbl`): each material and its quantity
 * per m³ in the material's unit. A material without a current price says
 * "Sin precio" and offers its price form right there (S12, 03-receta-al-centro).
 * No cost (S8).
 */
export function MixLines({
  items,
  onAddPrice,
}: {
  items: readonly MixDesignLineItem[];
  onAddPrice: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const labels = useMixDesignLabels();
  const rule = theme.borderWidths.default;
  return (
    <Box>
      <Box
        flexDirection="row"
        gap="s"
        paddingVertical="s"
        borderBottomColor="border"
        borderBottomWidth={rule}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Box flex={1}>
          <Text variant="label">{t('mixDesigns.detail.columnMaterial')}</Text>
        </Box>
        <Text variant="label">{t('mixDesigns.detail.columnQuantity')}</Text>
      </Box>
      {items.map(({ line, material, hasPrice }, index) => {
        const quantity = labels.quantity(
          line.quantityPerM3,
          material.quantityUnit,
        );
        return (
          <Box
            key={line.id}
            paddingVertical="s"
            borderBottomColor="divider"
            borderBottomWidth={index === items.length - 1 ? 0 : rule}
          >
            <Box
              flexDirection="row"
              gap="s"
              alignItems="center"
              accessible
              accessibilityLabel={
                hasPrice
                  ? `${material.name}, ${quantity}`
                  : `${material.name}, ${quantity}, ${t('costs.mixDesigns.noPrice')}`
              }
            >
              <Box flex={1} minWidth={0} gap="xs">
                <Text variant="body" fontWeight="700">
                  {material.name}
                </Text>
                {hasPrice ? null : (
                  <WarningLine label={t('costs.mixDesigns.noPrice')} />
                )}
              </Box>
              <Text variant="body" fontWeight="700" textAlign="right">
                {quantity}
              </Text>
            </Box>
            {hasPrice ? null : (
              <Box flexDirection="row">
                <LinkButton
                  label={t('mixDesigns.addPrice')}
                  accessibilityLabel={t('mixDesigns.addPriceFor', {
                    name: material.name,
                  })}
                  onPress={() => {
                    onAddPrice(material.id);
                  }}
                />
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}
