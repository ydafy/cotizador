import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { ListRow } from '@/shared/ui/list-row';
import { StatusLabel } from '@/shared/ui/status-label';

import { useMaterialLabels } from '../hooks/use-material-labels';
import type { MaterialListItem } from '../logic/material-rows';

/**
 * The materials, each with its kind (and density) and its current price, or
 * "Sin precio" with an icon when it has none (S12). Tapping a row opens it.
 */
export function MaterialList({
  items,
  onOpen,
}: {
  items: readonly MaterialListItem[];
  onOpen: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  return (
    <Box gap="s">
      {items.map(({ material, current }) => {
        const caption = labels.kindWithDensity(material);
        const price = current
          ? labels.priceWithUnit(current)
          : t('materials.noPrice');
        return (
          <ListRow
            key={material.id}
            title={material.name}
            caption={caption}
            accessibilityLabel={`${material.name}, ${caption}, ${price}`}
            trailing={
              current ? (
                <Text variant="title">{price}</Text>
              ) : (
                <StatusLabel label={price} tone="warning" />
              )
            }
            onPress={() => {
              onOpen(material.id);
            }}
            testID="material-row"
          />
        );
      })}
    </Box>
  );
}
