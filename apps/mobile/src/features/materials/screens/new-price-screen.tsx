import type { MaterialId } from '@cotizador/contracts/materials';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { currentPrice } from '@/shared/dated-prices';
import { leavingFirst } from '@/shared/submit-guard';
import { Box, Text } from '@/shared/theme/theme';
import { Notice } from '@/shared/ui/notice';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { useFormGuard } from '@/shared/use-form-guard';

import { PriceForm } from '../components/price-form';
import { useMaterialLabels } from '../hooks/use-material-labels';
import { useMaterial, useMaterialActions } from '../hooks/use-materials';
import { loadedMaterial, type MaterialPrice } from '../logic/material-rows';

/**
 * Adds a price to a material's history (S4). The line above the form names
 * the material and its price today, so the owner sees what the new one
 * replaces. The form waits for the material, because it dates the price from
 * the device's local date, and shows only the material it was opened for: a
 * route that changes in place mounts a new form for the new one. A failed
 * refresh shows its notice above the form, which keeps what was typed.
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
  const guard = useFormGuard();
  const loaded = loadedMaterial(data?.value, materialId);
  const material = loaded?.material;
  const current =
    data && loaded ? currentPrice(loaded.prices, data.today) : null;
  const notice = error ? (
    <Notice
      title={t(`materials.errors.${error}`)}
      actionLabel={error === 'notFound' ? undefined : t('materials.retry')}
      onAction={refresh}
    />
  ) : null;

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.priceForm.title')}
        onBack={leavingFirst(guard, onCancel)}
      />
      {data && material ? (
        <>
          {notice ? (
            <Box paddingHorizontal="l" paddingTop="l">
              {notice}
            </Box>
          ) : null}
          <PriceForm
            key={materialId}
            materialId={materialId}
            today={data.today}
            context={
              current
                ? t('materials.priceForm.currentPrice', {
                    name: material.name,
                    price: labels.priceWithUnit(current),
                  })
                : t('materials.priceForm.noCurrentPrice', {
                    name: material.name,
                  })
            }
            onSave={actions.addPrice}
            onSaved={onSaved}
            onCancel={onCancel}
            guard={guard}
          />
        </>
      ) : (
        <Box padding="l" gap="m">
          {notice ?? (
            <Text variant="body">{t('materials.detail.loading')}</Text>
          )}
        </Box>
      )}
    </Box>
  );
}
