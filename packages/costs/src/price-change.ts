import { sameDecimalText } from './amounts';
import type { MaterialPrice } from './material-rows';

type PriceUnit = Pick<MaterialPrice, 'purchaseUnit' | 'bagKg'>;

/**
 * Whether two prices are for the same purchase: the same unit and, for a bag,
 * the same kg. No partner gave a rule to convert between units, so any other
 * two prices never compare (S5, ADR 0007).
 */
export const comparablePrices = (a: PriceUnit, b: PriceUnit): boolean => {
  if (a.purchaseUnit !== b.purchaseUnit) {
    return false;
  }
  return (
    a.purchaseUnit !== 'bag' ||
    (a.bagKg !== null && b.bagKg !== null && sameDecimalText(a.bagKg, b.bagKg))
  );
};

/** What changed from one price to the next. */
export type PriceChange =
  | { kind: 'first' }
  | { kind: 'unitChanged' }
  /** The exact cents of difference: positive when it rose, 0 when equal. */
  | { kind: 'changed'; differenceCents: number };

/** The change from the price `before` to `price`; `before` is null when there is none. */
export const priceChange = (
  price: PriceUnit & Pick<MaterialPrice, 'priceBeforeIvaCents'>,
  before: (PriceUnit & Pick<MaterialPrice, 'priceBeforeIvaCents'>) | null,
): PriceChange => {
  if (before === null) {
    return { kind: 'first' };
  }
  if (!comparablePrices(price, before)) {
    return { kind: 'unitChanged' };
  }
  return {
    kind: 'changed',
    differenceCents: price.priceBeforeIvaCents - before.priceBeforeIvaCents,
  };
};
