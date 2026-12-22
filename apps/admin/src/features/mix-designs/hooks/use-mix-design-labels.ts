import { formatDecimalText } from '@cotizador/costs/amounts';
import type {
  MixDesign,
  MixDesignLineItem,
} from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

/**
 * The es-MX words of a mix design, as in the mobile app: "250 kg/cm²", and a
 * quantity in the unit of its material, "205 L". Numbers stay exact text
 * (ADR 0004).
 */
export function useMixDesignLabels() {
  const { t } = useTranslation();
  return {
    strength: ({ strengthKgCm2 }: MixDesign) =>
      t('costs.mixDesigns.units.strength', {
        value: formatDecimalText(strengthKgCm2),
      }),
    slump: ({ slumpCm }: MixDesign) =>
      t('costs.mixDesigns.units.slump', { value: formatDecimalText(slumpCm) }),
    maxAggregateSize: ({ maxAggregateSizeMm }: MixDesign) =>
      t('costs.mixDesigns.units.maxAggregateSize', {
        value: formatDecimalText(maxAggregateSizeMm),
      }),
    quantity: ({ line, material }: MixDesignLineItem) =>
      t('mixDesigns.detail.quantity', {
        quantity: formatDecimalText(line.quantityPerM3),
        unit: t(`costs.mixDesigns.quantityUnits.${material.quantityUnit}`),
      }),
  };
}
