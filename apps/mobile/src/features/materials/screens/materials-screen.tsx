import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { ScreenHeader, ScreenHeaderButton } from '@/shared/ui/screen-header';

import { EmptyState } from '../components/empty-state';
import { MaterialList } from '../components/material-list';
import { Notice } from '../components/notice';
import { useMaterials } from '../hooks/use-materials';
import { materialListItems } from '../logic/material-rows';

/**
 * The owner's materials (S3, S12): an empty list says what goes in it; each
 * material shows its current price for the device's date, or "Sin precio".
 * A failed refresh keeps the last list and offers to retry.
 */
export function MaterialsScreen({
  companyId,
  onBack,
  onAdd,
  onOpen,
}: {
  companyId: string;
  onBack: () => void;
  onAdd: () => void;
  onOpen: (materialId: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { data, error, refreshing, refresh } = useMaterials(companyId);
  const items = data
    ? materialListItems(data.value.materials, data.value.prices, data.today)
    : null;

  const addButton = (
    <ScreenHeaderButton
      icon="plus"
      label={t('materials.add')}
      onPress={onAdd}
    />
  );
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
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.title')}
        onBack={onBack}
        right={addButton}
      />
      <ScrollView refreshControl={refreshControl}>
        <Box padding="l" gap="m">
          {error ? (
            <Notice
              title={t('materials.loadFailed')}
              message={t(`materials.errors.${error}`)}
              actionLabel={t('materials.retry')}
              onAction={refresh}
            />
          ) : null}
          {items === null && !error ? (
            <Text variant="body">{t('materials.loading')}</Text>
          ) : null}
          {items?.length === 0 ? (
            <EmptyState
              title={t('materials.empty.title')}
              message={t('materials.empty.message')}
              caption={t('materials.empty.caption')}
              actionLabel={t('materials.add')}
              onAction={onAdd}
            />
          ) : null}
          {items && items.length > 0 ? (
            <>
              <Text variant="caption">
                {items.length === 1
                  ? t('materials.countOne')
                  : t('materials.countMany', { count: items.length })}
              </Text>
              <Button label={t('materials.add')} onPress={onAdd} />
              <MaterialList items={items} onOpen={onOpen} />
              <Text variant="caption">{t('materials.pullToRefresh')}</Text>
            </>
          ) : null}
        </Box>
      </ScrollView>
    </Box>
  );
}
