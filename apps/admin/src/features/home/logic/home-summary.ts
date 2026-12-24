import { pricesByMaterial } from '@cotizador/costs/dated-prices';
import type { MaterialOverview } from '@cotizador/costs/material-overview';
import type { Material, MaterialPrice } from '@cotizador/costs/material-rows';
import {
  priceTimeline,
  type TimelinePrice,
} from '@cotizador/costs/price-timeline';
import { sortedCopy } from '@cotizador/costs/sorted-copy';

/** The name of "Hola, Laura": the first word of the member's name. */
export const firstName = (displayName: string): string =>
  displayName.trim().split(/\s+/)[0] ?? '';

/** How many materials each kind has, in the order of the list; a kind with none is left out. */
export const kindCounts = (
  overviews: readonly MaterialOverview[],
): { kind: Material['kind']; count: number }[] => {
  const counts = new Map<Material['kind'], number>();
  for (const { material } of overviews) {
    counts.set(material.kind, (counts.get(material.kind) ?? 0) + 1);
  }
  return Array.from(counts, ([kind, count]) => ({ kind, count }));
};

/**
 * "Necesita tu atención" (S9): the materials without a current price, then
 * those whose price needs review (S4), oldest first. Ties keep the order of
 * the list.
 */
export const materialsToAttend = (
  overviews: readonly MaterialOverview[],
): MaterialOverview[] =>
  sortedCopy(
    overviews.filter(({ needsReview }) => needsReview),
    // ISO dates compare as text, and no price goes before any of them.
    (a, b) =>
      (a.current?.validFrom ?? '').localeCompare(b.current?.validFrom ?? ''),
  );

/** The first two names, by name, and how many more there are, as in the mobile app. */
export const namesToShow = (
  materials: readonly Material[],
): { names: string[]; more: number } => {
  const names = sortedCopy(
    materials.map(({ name }) => name),
    (a, b) => a.localeCompare(b, 'es-MX'),
  ).slice(0, 2);
  return { names, more: materials.length - names.length };
};

/** One price of a material, with its change from the one before (S5). */
export interface MaterialPriceStep {
  material: Material;
  price: TimelinePrice;
}

const byMaterial = (a: MaterialPriceStep, b: MaterialPriceStep): number =>
  a.material.name.localeCompare(b.material.name, 'es-MX') ||
  a.material.id.localeCompare(b.material.id);

/**
 * As of `today` (the device's local date): the newest price in effect of all
 * the materials, or null, and every scheduled price, soonest first. Two on
 * the same day go by the material's name.
 */
export const priceSteps = (
  materials: readonly Material[],
  prices: readonly MaterialPrice[],
  today: string,
): { latest: MaterialPriceStep | null; scheduled: MaterialPriceStep[] } => {
  const pricesOf = pricesByMaterial(prices);
  const steps = materials.flatMap((material) =>
    // The scheduled prices and the current one are always among the latest.
    priceTimeline(pricesOf.get(material.id) ?? [], today).latest.map(
      (price) => ({ material, price }),
    ),
  );
  const [latest = null] = sortedCopy(
    steps.filter(({ price }) => price.status === 'current'),
    (a, b) =>
      b.price.validFrom.localeCompare(a.price.validFrom) || byMaterial(a, b),
  );
  return {
    latest,
    scheduled: sortedCopy(
      steps.filter(({ price }) => price.status === 'scheduled'),
      (a, b) =>
        a.price.validFrom.localeCompare(b.price.validFrom) || byMaterial(a, b),
    ),
  };
};

/** The reads of Inicio that failed, for its notices. */
export type FailedPart = 'all' | 'materials' | 'mixDesigns';

/** The sentences of an error message. */
const sentences = (text: string): string[] => text.split(/(?<=\.)\s+/);

/**
 * Two different reasons as one text: what each part says on its own, and the
 * last sentences that both share, once.
 */
export const reasonsApart = (
  materials: string,
  mixDesigns: string,
): { materials: string; mixDesigns: string; shared: string } => {
  const own = [sentences(materials), sentences(mixDesigns)] as const;
  const [first, second] = own;
  const shared: string[] = [];
  while (
    first.length > 1 &&
    second.length > 1 &&
    first.at(-1) === second.at(-1)
  ) {
    shared.unshift(first.pop() ?? '');
    second.pop();
  }
  return {
    materials: first.join(' '),
    mixDesigns: second.join(' '),
    shared: shared.join(' '),
  };
};

type PartState = {
  data: object | null;
  error: string | null;
  loading: boolean;
};

/** The last read failed, and no other one is on its way. */
export const hasFailed = ({ error, loading }: PartState): boolean =>
  error !== null && !loading;

/**
 * One notice when both first loads or both refreshes failed, and else one for
 * each that failed. A part that loads again has no failure to tell.
 */
export const failedParts = (
  materials: PartState,
  mixDesigns: PartState,
): FailedPart[] => {
  if (
    hasFailed(materials) &&
    hasFailed(mixDesigns) &&
    (materials.data === null) === (mixDesigns.data === null)
  ) {
    return ['all'];
  }
  return [
    ...(hasFailed(materials) ? (['materials'] as const) : []),
    ...(hasFailed(mixDesigns) ? (['mixDesigns'] as const) : []),
  ];
};
