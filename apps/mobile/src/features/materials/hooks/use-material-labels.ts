import { formatCents, formatDecimalText } from '@cotizador/costs/amounts';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import { useTranslation } from 'react-i18next';

import { useDateLabel } from '@/shared/use-date-label';

type PriceUnit = Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'>;

const bagKg = (price: PriceUnit) =>
  price.bagKg === null ? '' : formatDecimalText(price.bagKg);

/**
 * The es-MX words for a material and its prices: the kind, "por tonelada",
 * "$245.00 por bulto de 50 kg", and dates such as "1 dic 2026". Amounts come
 * from integer cents (@cotizador/costs/amounts).
 */
export function useMaterialLabels() {
  const { t } = useTranslation();
  const date = useDateLabel();

  const perUnit = (price: PriceUnit) =>
    t(`costs.materials.perUnit.${price.purchaseUnit}`, { bagKg: bagKg(price) });

  const kind = (material: Pick<Material, 'kind'>) =>
    t(`costs.materials.kinds.${material.kind}`);

  return {
    kind,
    /** The kind, with the density when the material has one. */
    kindWithDensity: (material: Pick<Material, 'kind' | 'densityKgPerM3'>) =>
      material.densityKgPerM3 === null
        ? kind(material)
        : t('materials.kindWithDensity', {
            kind: kind(material),
            density: formatDecimalText(material.densityKgPerM3),
          }),
    quantityUnit: (material: Pick<Material, 'quantityUnit'>) =>
      t(`costs.materials.quantityUnits.${material.quantityUnit}`),
    perUnit,
    /** "$245.00 por bulto de 50 kg sin IVA". */
    priceWithUnit: (
      price: PriceUnit & Pick<MaterialPrice, 'priceBeforeIvaCents'>,
    ) =>
      t('costs.materials.priceWithUnit', {
        price: formatCents(price.priceBeforeIvaCents),
        per: perUnit(price),
      }),
    /** "$3,590.00 / t", for the history. */
    historyPrice: (
      price: PriceUnit & Pick<MaterialPrice, 'priceBeforeIvaCents'>,
    ) =>
      t('materials.detail.historyPrice', {
        price: formatCents(price.priceBeforeIvaCents),
        unit: t(`costs.materials.unitShort.${price.purchaseUnit}`, {
          bagKg: bagKg(price),
        }),
      }),
    /** "1 dic 2026" for an ISO date. */
    date,
  };
}
