import { materialListItems } from '@cotizador/costs/material-rows';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { useJustSaved } from '@/shared/just-saved';
import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Notice } from '@/shared/ui/notice';
import { ListSkeleton } from '@/shared/ui/skeleton';

import { MaterialList } from '../components/material-list';
import { useMaterials } from '../hooks/use-materials';

/**
 * The owner's materials list without its header (S3, S12), so the materials
 * screen and step 1 and 2 of "Configura tu planta" show the same list: an
 * empty list says what goes in it; each material shows its current price for
 * the device's date, or "Sin precio". A failed refresh keeps the last list
 * and offers to retry. It reads on focus and shows the list's shape until the
 * first answer (S13). Back from a new material, its row says "Nuevo" (S9);
 * the toast that names it is the form's (S14).
 */
export function MaterialsPanel({
  companyId,
  onAdd,
  onOpen,
}: {
  companyId: string;
  onAdd: () => void;
  onOpen: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { data, error, refreshing, refresh } = useMaterials(companyId);
  const saved = useJustSaved('material');
  const items = data
    ? materialListItems(data.value.materials, data.value.prices, data.today)
    : null;

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      colors={[theme.colors.accent]}
      progressBackgroundColor={theme.colors.surface}
      tintColor={theme.colors.accent}
    />
  );

  return (
    <ScrollView refreshControl={refreshControl}>
      <Box padding="l" gap="m">
        {error ? (
          <Notice
            title={t('materials.loadFailed')}
            message={t(`costs.materials.errors.${error}`)}
            actionLabel={t('materials.retry')}
            onAction={refresh}
          />
        ) : null}
        {items === null && !error ? (
          <ListSkeleton testID="materials-loading" />
        ) : null}
        {items?.length === 0 ? (
          <EmptyState
            title={t('materials.empty.title')}
            message={t('materials.empty.message')}
            caption={t('materials.empty.caption')}
            actionLabel={t('materials.add')}
            onAction={onAdd}
            actionTestID="materials-add"
          />
        ) : null}
        {items && items.length > 0 ? (
          <>
            <Text variant="caption">
              {items.length === 1
                ? t('materials.countOne')
                : t('materials.countMany', { count: items.length })}
            </Text>
            <Button
              label={t('materials.add')}
              onPress={onAdd}
              testID="materials-add"
            />
            <MaterialList
              items={items}
              newId={saved?.id ?? null}
              onOpen={onOpen}
            />
            <Text variant="caption">{t('materials.pullToRefresh')}</Text>
          </>
        ) : null}
      </Box>
    </ScrollView>
  );
}
