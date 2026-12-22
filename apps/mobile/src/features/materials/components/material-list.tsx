import type { MaterialListItem } from '@cotizador/costs/material-rows';
import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { ListRow } from '@/shared/ui/list-row';
import { StatusLabel } from '@/shared/ui/status-label';

import { useMaterialLabels } from '../hooks/use-material-labels';

/**
 * The materials, each with its kind (and density) and its current price, or
 * "Sin precio" with an icon when it has none (S12). The material just saved
 * says "Nuevo" (S9). Tapping a row opens it.
 */
export function MaterialList({
  items,
  newId = null,
  onOpen,
}: {
  items: readonly MaterialListItem[];
  /** The material just saved, marked on its row. */
  newId?: string | null;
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
          : t('costs.materials.noPrice');
        const badge =
          material.id === newId ? t('materials.newBadge') : undefined;
        return (
          <ListRow
            key={material.id}
            title={material.name}
            caption={caption}
            badge={badge}
            accessibilityLabel={[material.name, badge, caption, price]
              .filter(Boolean)
              .join(', ')}
            trailing={
              current ? (
                <Text variant="title">{price}</Text>
              ) : (
                <StatusLabel label={price} tone="warning" size="compact" />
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
