import type { MaterialId } from '@cotizador/contracts/materials';
import { currentPrice } from '@cotizador/costs/dated-prices';
import {
  loadedMaterial,
  type MaterialPrice,
} from '@cotizador/costs/material-rows';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { leavingFirst } from '@/shared/submit-guard';
import { Box } from '@/shared/theme/theme';
import { useToast } from '@/shared/toast';
import { Notice } from '@/shared/ui/notice';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { useFormGuard } from '@/shared/use-form-guard';

import { PriceForm } from '../components/price-form';
import { PriceFormSkeleton } from '../components/price-form-skeleton';
import { useMaterialLabels } from '../hooks/use-material-labels';
import { useMaterial, useMaterialActions } from '../hooks/use-materials';

/**
 * Adds a price to a material's history (S4). The line above the form names
 * the material and its price today, so the owner sees what the new one
 * replaces. The form waits for the material, with its shape and its dock on
 * screen (S13), because it dates the price from the device's local date, and
 * shows only the material it was opened for: a
 * route that changes in place mounts a new form for the new one. A failed
 * refresh shows its notice above the form, which keeps what was typed. A
 * toast confirms the saved price (S14). Opened right after its material was
 * saved (`afterNewMaterial`, S15), its secondary action is "Ahora no", which
 * leaves the material without a price and names it again in the toast.
 */
export function NewPriceScreen({
  companyId,
  materialId,
  afterNewMaterial = false,
  onSaved,
  onCancel,
}: {
  companyId: string;
  materialId: MaterialId;
  afterNewMaterial?: boolean;
  onSaved: (price: MaterialPrice) => void;
  /** Cancel, Back, or "Ahora no". */
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const labels = useMaterialLabels();
  const { data, error, refresh } = useMaterial(companyId, materialId);
  const actions = useMaterialActions(companyId);
  const guard = useFormGuard();
  const loaded = loadedMaterial(data?.value, materialId);
  const material = loaded?.material;
  const current =
    data && loaded ? currentPrice(loaded.prices, data.today) : null;
  const leave = () => {
    if (afterNewMaterial && material) {
      toast.show({
        message: t('materials.saved', { name: material.name }),
        tone: 'success',
      });
    }
    onCancel();
  };
  const cancelLabel = afterNewMaterial
    ? t('materials.priceForm.skip')
    : undefined;
  const notice = error ? (
    <Notice
      title={t(`costs.materials.errors.${error}`)}
      actionLabel={error === 'notFound' ? undefined : t('materials.retry')}
      onAction={refresh}
    />
  ) : null;

  return (
    <Box flex={1} backgroundColor="background">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('materials.priceForm.title')}
        onBack={leavingFirst(guard, leave)}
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
            onSaved={(price) => {
              toast.show({
                message: t('materials.priceSaved', { name: material.name }),
                tone: 'success',
              });
              onSaved(price);
            }}
            onCancel={leave}
            cancelLabel={cancelLabel}
            cancelTestID={afterNewMaterial ? 'price-skip' : undefined}
            guard={guard}
          />
        </>
      ) : notice ? (
        <Box padding="l" gap="m">
          {notice}
        </Box>
      ) : (
        <PriceFormSkeleton cancelLabel={cancelLabel} onCancel={leave} />
      )}
    </Box>
  );
}
