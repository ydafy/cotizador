import type { QuantityUnit } from '@cotizador/contracts/materials';
import { formatDecimalText } from '@cotizador/costs/amounts';
import type { MixDesign } from '@cotizador/costs/mix-design-rows';
import { useTranslation } from 'react-i18next';

/**
 * The es-MX words for a mix design: its facts with their units ("250
 * kg/cm²"), a short summary for the list, and a quantity with the unit of its
 * material ("1,550.5 kg", "205 L"). Numbers stay exact text (ADR 0004).
 */
export function useMixDesignLabels() {
  const { t } = useTranslation();
  const number = formatDecimalText;
  return {
    strength: (mix: Pick<MixDesign, 'strengthKgCm2'>) =>
      t('costs.mixDesigns.units.strength', {
        value: number(mix.strengthKgCm2),
      }),
    slump: (mix: Pick<MixDesign, 'slumpCm'>) =>
      t('costs.mixDesigns.units.slump', { value: number(mix.slumpCm) }),
    maxAggregateSize: (mix: Pick<MixDesign, 'maxAggregateSizeMm'>) =>
      t('costs.mixDesigns.units.maxAggregateSize', {
        value: number(mix.maxAggregateSizeMm),
      }),
    /** "f'c 250 · Rev. 10 · TMA 19", under a mix design's name. */
    summary: (
      mix: Pick<MixDesign, 'strengthKgCm2' | 'slumpCm' | 'maxAggregateSizeMm'>,
    ) =>
      t('costs.mixDesigns.summary', {
        strength: number(mix.strengthKgCm2),
        slump: number(mix.slumpCm),
        maxAggregateSize: number(mix.maxAggregateSizeMm),
      }),
    /** The short unit of a material's quantities: "kg" or "L". */
    unit: (unit: QuantityUnit) => t(`costs.mixDesigns.quantityUnits.${unit}`),
    quantity: (quantity: string, unit: QuantityUnit) =>
      t('mixDesigns.quantity', {
        quantity: number(quantity),
        unit: t(`costs.mixDesigns.quantityUnits.${unit}`),
      }),
  };
}
