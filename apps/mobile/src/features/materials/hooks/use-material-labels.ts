import { useTranslation } from 'react-i18next';

import { formatCents, formatDecimalText } from '@/shared/amounts';
import { isoDateParts } from '@/shared/local-date';
import type { Material, MaterialPrice } from '../logic/material-rows';

const MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

type PriceUnit = Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'>;

const bagKg = (price: PriceUnit) =>
  price.bagKg === null ? '' : formatDecimalText(price.bagKg);

/**
 * The es-MX words for a material and its prices: the kind, "por tonelada",
 * "$245.00 por bulto de 50 kg", and dates such as "1 dic 2026". Amounts come
 * from integer cents (shared/amounts).
 */
export function useMaterialLabels() {
  const { t } = useTranslation();

  const perUnit = (price: PriceUnit) =>
    t(`materials.perUnit.${price.purchaseUnit}`, { bagKg: bagKg(price) });

  const kind = (material: Pick<Material, 'kind'>) =>
    t(`materials.kinds.${material.kind}`);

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
      t(`materials.quantityUnits.${material.quantityUnit}`),
    perUnit,
    /** "$245.00 por bulto de 50 kg". */
    priceWithUnit: (price: PriceUnit & Pick<MaterialPrice, 'priceCents'>) =>
      t('materials.priceWithUnit', {
        price: formatCents(price.priceCents),
        per: perUnit(price),
      }),
    /** "$3,590.00 / t", for the history. */
    historyPrice: (price: PriceUnit & Pick<MaterialPrice, 'priceCents'>) =>
      t('materials.detail.historyPrice', {
        price: formatCents(price.priceCents),
        unit: t(`materials.unitShort.${price.purchaseUnit}`, {
          bagKg: bagKg(price),
        }),
      }),
    /** "1 dic 2026" for an ISO date. */
    date: (iso: string) => {
      const parts = isoDateParts(iso);
      const month = parts ? MONTH_KEYS[parts.month - 1] : undefined;
      return parts && month
        ? t('materials.date', {
            day: parts.day,
            month: t(`materials.months.${month}`),
            year: parts.year,
          })
        : iso;
    },
  };
}
