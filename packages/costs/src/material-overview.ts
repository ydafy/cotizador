import { MATERIAL_KINDS } from '@cotizador/contracts/materials';

import { pricesByMaterial } from './dated-prices';
import {
  materialListItems,
  type Material,
  type MaterialListItem,
  type MaterialPrice,
} from './material-rows';
import { priceNeedsReview } from './price-review';
import { nextScheduledPrice, priceTrend, type PriceTrend } from './price-trend';
import { sortedCopy } from './sorted-copy';

/** What a material's card shows. */
export interface MaterialOverview extends MaterialListItem {
  /** The next price dated after today, in any purchase unit. */
  scheduled: MaterialPrice | null;
  /** Null with no current price. */
  trend: PriceTrend | null;
  /** It counts in "Para revisar" (S4). */
  needsReview: boolean;
}

const byKindThenName = (a: Material, b: Material): number =>
  MATERIAL_KINDS.indexOf(a.kind) - MATERIAL_KINDS.indexOf(b.kind) ||
  a.name.localeCompare(b.name, 'es-MX');

/**
 * Each material with what its card shows as of `today` (the device's local
 * date), in the order of MATERIAL_KINDS and then by name.
 */
export const materialOverviews = (
  materials: readonly Material[],
  prices: readonly MaterialPrice[],
  today: string,
): MaterialOverview[] => {
  const byMaterial = pricesByMaterial(prices);
  return materialListItems(
    sortedCopy(materials, byKindThenName),
    prices,
    today,
  ).map((item) => {
    const own = byMaterial.get(item.material.id) ?? [];
    return {
      ...item,
      scheduled: nextScheduledPrice(own, today),
      trend: priceTrend(own, today),
      needsReview: priceNeedsReview(item.current, today),
    };
  });
};
