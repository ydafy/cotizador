import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { Icon } from '@/shared/ui/icon';
import { ListRow } from '@/shared/ui/list-row';

import { pendingCaption, pendingTarget } from '../logic/setup-card';
import type { PendingItem, PendingItems } from '../logic/setup-progress';

/** Opens the only one that needs the fix, or the list. */
const open = (
  item: PendingItem,
  one: (id: string) => void,
  list: () => void,
) => {
  const target = pendingTarget(item);
  if (target.kind === 'one') {
    one(target.id);
  } else {
    list();
  }
};

/**
 * "Necesita tu atención" (S5, the artboard's `.group`): one row per kind of
 * pending item, each with a warning icon and a chevron, that opens the fix:
 * the only one that needs it, or its list. Nothing when nothing is pending.
 */
export function AttentionList({
  pending,
  onOpenMaterial,
  onOpenMaterials,
  onOpenMixDesign,
  onOpenMixDesigns,
}: {
  pending: PendingItems;
  onOpenMaterial: (id: string) => void;
  onOpenMaterials: () => void;
  onOpenMixDesign: (id: string) => void;
  onOpenMixDesigns: () => void;
}) {
  const { t } = useTranslation();
  const caption = (item: PendingItem): string => {
    const { names, more } = pendingCaption(item);
    const [first = '', second = ''] = names;
    if (more > 0) {
      return t('setup.attention.namesMore', {
        names: names.join(', '),
        count: more,
      });
    }
    return names.length === 2
      ? t('setup.attention.namesTwo', { first, second })
      : first;
  };
  const rows = [
    {
      key: 'materials',
      item: pending.materialsWithoutPrice,
      title:
        pending.materialsWithoutPrice.count === 1
          ? t('setup.attention.materialsOne')
          : t('setup.attention.materialsMany', {
              count: pending.materialsWithoutPrice.count,
            }),
      onPress: () => {
        open(pending.materialsWithoutPrice, onOpenMaterial, onOpenMaterials);
      },
    },
    {
      key: 'mixDesigns',
      item: pending.mixDesignsWithoutPrice,
      title:
        pending.mixDesignsWithoutPrice.count === 1
          ? t('setup.attention.mixDesignsOne')
          : t('setup.attention.mixDesignsMany', {
              count: pending.mixDesignsWithoutPrice.count,
            }),
      onPress: () => {
        open(pending.mixDesignsWithoutPrice, onOpenMixDesign, onOpenMixDesigns);
      },
    },
  ].filter((row) => row.item.count > 0);
  if (rows.length === 0) {
    return null;
  }
  return (
    <Box gap="s">
      <Text variant="title" accessibilityRole="header">
        {t('setup.attention.title')}
      </Text>
      {rows.map((row) => {
        const text = caption(row.item);
        return (
          <ListRow
            key={row.key}
            leading=<Icon name="warning" color="warning" size={20} />
            title={row.title}
            caption={text}
            accessibilityLabel={t('setup.attention.rowLabel', {
              title: row.title,
              caption: text,
            })}
            accessibilityHint={t('setup.attention.openHint')}
            onPress={row.onPress}
            testID={`home-attention-${row.key}`}
          />
        );
      })}
    </Box>
  );
}
