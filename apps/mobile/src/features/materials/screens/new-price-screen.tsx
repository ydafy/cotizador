import type { MaterialId } from '@cotizador/contracts/materials';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { Box, Text } from '@/shared/theme/theme';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { Notice } from '../components/notice';
import { PriceForm } from '../components/price-form';
import { useMaterialLabels } from '../hooks/use-material-labels';
import { useMaterial, useMaterialActions } from '../hooks/use-materials';
import { currentPrice } from '../logic/material-prices';
import type { MaterialPrice } from '../logic/material-rows';

/**
 * Adds a price to a material's history (S4). The line above the form names
 * the material and its price today, so the owner sees what the new one
 * replaces. The form waits for the material, because it dates the price from
 * the device's local date.
 */
export function NewPriceScreen({
  companyId,
  materialId,
  onSaved,
  onCancel,
}: {
  companyId: string;
  materialId: MaterialId;
  onSaved: (price: MaterialPrice) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const labels = useMaterialLabels();
  const { data, error, refresh } = useMaterial(companyId, materialId);
  const actions = useMaterialActions(companyId);
  const material = data?.value.material;
  const current = data ? currentPrice(data.value.prices, data.today) : null;

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader title={t('materials.priceForm.title')} onBack={onCancel} />
      {data && material ? (
        <PriceForm
          materialId={materialId}
          today={data.today}
          context={
            current
              ? t('materials.priceForm.currentPrice', {
                  name: material.name,
                  price: labels.priceWithUnit(current),
                })
              : t('materials.priceForm.noCurrentPrice', { name: material.name })
          }
          onSave={actions.addPrice}
          onSaved={onSaved}
          onCancel={onCancel}
        />
      ) : (
        <Box padding="l" gap="m">
          {error ? (
            <Notice
              title={t(`materials.errors.${error}`)}
              actionLabel={
                error === 'notFound' ? undefined : t('materials.retry')
              }
              onAction={refresh}
            />
          ) : (
            <Text variant="body">{t('materials.detail.loading')}</Text>
          )}
        </Box>
      )}
    </Box>
  );
}
