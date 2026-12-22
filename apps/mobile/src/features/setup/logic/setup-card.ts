import type { PendingItem, SetupStep, SetupSummary } from './setup-progress';

/** The line under each step of the setup card, as a key of `setup.card.detail`. */
export type StepDetailKey =
  | 'materialsNone'
  | 'materialsSavedOne'
  | 'materialsSavedMany'
  | 'pricesWaiting'
  | 'pricesDone'
  | 'pricesMissingOne'
  | 'pricesMissingMany'
  | 'mixDesignsNone'
  | 'mixDesignsSavedOne'
  | 'mixDesignsSavedMany';

const counted = (
  count: number,
  one: StepDetailKey,
  many: StepDetailKey,
): { key: StepDetailKey; count: number } => ({
  key: count === 1 ? one : many,
  count,
});

/**
 * What a step of the setup card says (S4): how many materials or active mix
 * designs there are, and how many materials still miss a price. Prices wait
 * for the first material.
 */
export const stepDetail = (
  step: SetupStep,
  summary: SetupSummary,
): { key: StepDetailKey; count: number } => {
  if (step === 'materials') {
    return summary.materialCount === 0
      ? { key: 'materialsNone', count: 0 }
      : counted(
          summary.materialCount,
          'materialsSavedOne',
          'materialsSavedMany',
        );
  }
  if (step === 'prices') {
    if (summary.materialCount === 0) {
      return { key: 'pricesWaiting', count: 0 };
    }
    return summary.withoutPriceCount === 0
      ? { key: 'pricesDone', count: 0 }
      : counted(
          summary.withoutPriceCount,
          'pricesMissingOne',
          'pricesMissingMany',
        );
  }
  return summary.activeMixDesignCount === 0
    ? { key: 'mixDesignsNone', count: 0 }
    : counted(
        summary.activeMixDesignCount,
        'mixDesignsSavedOne',
        'mixDesignsSavedMany',
      );
};

/**
 * Where a pending item opens its fix (S5): the only one that needs it, or the
 * list when there are more.
 */
export const pendingTarget = (
  item: PendingItem,
): { kind: 'one'; id: string } | { kind: 'list' } =>
  item.id === null ? { kind: 'list' } : { kind: 'one', id: item.id };

/** The names a pending item shows, and how many more need the fix. */
export const pendingCaption = (
  item: PendingItem,
): { names: string[]; more: number } => ({
  names: item.names,
  more: item.count - item.names.length,
});
