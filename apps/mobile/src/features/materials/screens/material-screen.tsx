import { formatCents, formatDecimalText } from '@cotizador/costs/amounts';
import { priceHistory } from '@cotizador/costs/dated-prices';
import { loadedMaterial } from '@cotizador/costs/material-rows';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView } from 'react-native';

import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { FigureCard } from '@/shared/ui/figure-card';
import { Notice } from '@/shared/ui/notice';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { MaterialSkeleton } from '../components/material-skeleton';
import { PriceHistory } from '../components/price-history';
import { useMaterialLabels } from '../hooks/use-material-labels';
import { useMaterial } from '../hooks/use-materials';

/**
 * One material (S3, S4): its kind and mix unit, the current price for the
 * device's date, and the whole history, newest first, with a future price
 * "Programado". There is no edit or delete; a change is a new price. Its
 * shape shows until the first answer (S13).
 */
export function MaterialScreen({
  companyId,
  materialId,
  onBack,
  onAddPrice,
}: {
  companyId: string;
  materialId: string;
  onBack: () => void;
  onAddPrice: () => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const labels = useMaterialLabels();
  const { data, error, refreshing, refresh } = useMaterial(
    companyId,
    materialId,
  );
  // A route that changes in place keeps the previous answer until the new
  // read arrives; the screen must never show that material.
  const loaded = loadedMaterial(data?.value, materialId);
  const material = loaded?.material;
  const history = loaded && data ? priceHistory(loaded.prices, data.today) : [];
  const current = history.find((row) => row.status === 'current');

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
      <StatusBar style="light" />
      <ScreenHeader title={material?.name ?? ''} onBack={onBack} />
      <ScrollView refreshControl={refreshControl}>
        <Box padding="l" gap="l">
          {error ? (
            <Notice
              title={t(`costs.materials.errors.${error}`)}
              actionLabel={
                error === 'notFound' ? undefined : t('materials.retry')
              }
              onAction={refresh}
            />
          ) : null}
          {!material && !error ? <MaterialSkeleton /> : null}
          {material ? (
            <>
              <Box gap="xs">
                <Text variant="caption">
                  {t('materials.detail.mixesIn', {
                    kind: labels.kind(material),
                    unit: labels.quantityUnit(material),
                  })}
                </Text>
                {material.densityKgPerM3 === null ? null : (
                  <Text variant="caption">
                    {t('materials.detail.density', {
                      density: formatDecimalText(material.densityKgPerM3),
                    })}
                  </Text>
                )}
              </Box>
              <FigureCard
                label={t('materials.detail.currentPrice')}
                figure={
                  current ? formatCents(current.priceBeforeIvaCents) : undefined
                }
                caption={
                  current
                    ? t('materials.detail.since', {
                        per: labels.perUnit(current),
                        date: labels.date(current.validFrom),
                      })
                    : t('materials.detail.noCurrentPrice')
                }
              />
              <Button
                label={t('materials.detail.addPrice')}
                onPress={onAddPrice}
              />
              <PriceHistory rows={history} />
            </>
          ) : null}
        </Box>
      </ScrollView>
    </Box>
  );
}
