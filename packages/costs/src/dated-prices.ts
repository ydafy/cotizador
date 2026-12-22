import { sortedCopy } from './sorted-copy';

/** How the history shows a price on a given day: the keys under materials.status in es-MX.json. */
export const PRICE_STATUSES = ['scheduled', 'current', 'previous'] as const;
export type PriceStatus = (typeof PRICE_STATUSES)[number];

interface DatedPrice {
  /** The date it takes effect, YYYY-MM-DD. */
  validFrom: string;
}

// ISO dates compare as text. One price per material and day (the unique
// constraint), so no two rows of one material tie.
const newestFirst = <T extends DatedPrice>(prices: readonly T[]): T[] =>
  sortedCopy(prices, (a, b) => b.validFrom.localeCompare(a.validFrom));

/**
 * A material's price history, newest first, as of `today` (the device's
 * local date, YYYY-MM-DD). A price dated after today is `scheduled`, the
 * latest one on or before today is `current`, and older ones are `previous`
 * (S4, S12).
 */
export const priceHistory = <T extends DatedPrice>(
  prices: readonly T[],
  today: string,
): (T & { status: PriceStatus })[] => {
  let currentSeen = false;
  return newestFirst(prices).map((price): T & { status: PriceStatus } => {
    if (price.validFrom > today) {
      return { ...price, status: 'scheduled' };
    }
    const status: PriceStatus = currentSeen ? 'previous' : 'current';
    currentSeen = true;
    return { ...price, status };
  });
};

/** The current price as of `today`, or null with none on or before it. */
export const currentPrice = <T extends DatedPrice>(
  prices: readonly T[],
  today: string,
): T | null =>
  newestFirst(prices).find((price) => price.validFrom <= today) ?? null;

/** The prices of each material, in the given order, by material id. */
export const pricesByMaterial = <T extends { materialId: string }>(
  prices: readonly T[],
): Map<string, T[]> => {
  const byMaterial = new Map<string, T[]>();
  for (const price of prices) {
    const list = byMaterial.get(price.materialId) ?? [];
    list.push(price);
    byMaterial.set(price.materialId, list);
  }
  return byMaterial;
};

/** The materials with a price on or before `today` (the device's local date). */
export const pricedMaterialIds = (
  prices: readonly (DatedPrice & { materialId: string })[],
  today: string,
): Set<string> => {
  const priced = new Set<string>();
  for (const [materialId, list] of pricesByMaterial(prices)) {
    if (currentPrice(list, today)) {
      priced.add(materialId);
    }
  }
  return priced;
};
