import { currentPrice, pricedMaterialIds } from '@cotizador/costs/dated-prices';
import { sortedCopy } from '@cotizador/costs/sorted-copy';

/** The three steps of "Configura tu planta" (S12), in order. */
export const SETUP_STEPS = ['materials', 'prices', 'mixDesigns'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** Where the owner's data stands: the first step that misses something, or complete. */
export type SetupProgress = SetupStep | 'complete';

/** What the wizard shows: a step, or "Configuración lista". */
export type SetupView = SetupStep | 'done';

/** How the step indicator marks a step. */
export type StepMark = 'done' | 'current' | 'pending';

export interface SetupMaterial {
  id: string;
  name: string;
}

/** The date a material's price takes effect; the amount is not needed here. */
export interface SetupPrice {
  materialId: string;
  /** YYYY-MM-DD. */
  validFrom: string;
}

export interface SetupMixDesign {
  id: string;
  /** Null while the mix design is in use. */
  archivedAt: string | null;
}

/** What the setup reads of the owner's company. */
export interface SetupFacts {
  materials: readonly SetupMaterial[];
  prices: readonly SetupPrice[];
  mixDesigns: readonly SetupMixDesign[];
}

/** The owner's home summary (S12). No money: it never shows a cost (S8). */
export interface SetupSummary {
  materialCount: number;
  /** Materials with no price on or before today; a scheduled one does not count. */
  withoutPriceCount: number;
  activeMixDesignCount: number;
  /** The newest price in effect today, or null when none is. */
  latestPriceChange: { materialName: string; validFrom: string } | null;
}

/**
 * Counts what the owner entered, as of `today` (the device's local date,
 * YYYY-MM-DD). The latest price change is the newest price already in effect;
 * two on the same day go by material name.
 */
export const setupSummary = (
  facts: SetupFacts,
  today: string,
): SetupSummary => {
  const byMaterial = new Map<string, SetupPrice[]>();
  for (const price of facts.prices) {
    const list = byMaterial.get(price.materialId) ?? [];
    list.push(price);
    byMaterial.set(price.materialId, list);
  }
  let withoutPriceCount = 0;
  let latestPriceChange: SetupSummary['latestPriceChange'] = null;
  for (const material of facts.materials) {
    const current = currentPrice(byMaterial.get(material.id) ?? [], today);
    if (!current) {
      withoutPriceCount += 1;
      continue;
    }
    const newer =
      latestPriceChange === null ||
      current.validFrom > latestPriceChange.validFrom ||
      (current.validFrom === latestPriceChange.validFrom &&
        material.name.localeCompare(latestPriceChange.materialName, 'es-MX') <
          0);
    if (newer) {
      latestPriceChange = {
        materialName: material.name,
        validFrom: current.validFrom,
      };
    }
  }
  return {
    materialCount: facts.materials.length,
    withoutPriceCount,
    activeMixDesignCount: facts.mixDesigns.filter(
      (mix) => mix.archivedAt === null,
    ).length,
    latestPriceChange,
  };
};

/**
 * The step from the data, never from saved progress (S12): no material is
 * step 1, a material without a current price is step 2, no active mix design
 * is step 3.
 */
export const setupProgress = (summary: SetupSummary): SetupProgress => {
  if (summary.materialCount === 0) {
    return 'materials';
  }
  if (summary.withoutPriceCount > 0) {
    return 'prices';
  }
  if (summary.activeMixDesignCount === 0) {
    return 'mixDesigns';
  }
  return 'complete';
};

/**
 * Whether the home shows only "Configura tu planta" (S5): while the company
 * has no active mix design. Unlike `setupProgress`, a material without a
 * current price never brings it back; that becomes a pending item. Inside
 * setup mode, `setupProgress` still picks the wizard's step.
 */
export const inSetupMode = (summary: SetupSummary): boolean =>
  summary.activeMixDesignCount === 0;

/**
 * What the home tells the tab bar (S4): `checking` before the first answer,
 * `setup` or `ready` from `inSetupMode`, and `failed` when the first read
 * failed. A failed refresh keeps the mode of the last answer.
 */
export type SetupMode = 'checking' | 'setup' | 'ready' | 'failed';

export const setupMode = (
  summary: SetupSummary | null,
  failed: boolean,
): SetupMode => {
  if (summary) {
    return inSetupMode(summary) ? 'setup' : 'ready';
  }
  return failed ? 'failed' : 'checking';
};

/** A mix design with its name, for a pending item. */
export interface PendingMixDesign extends SetupMixDesign {
  name: string;
}

/** A recipe line: which material a mix design uses. */
export interface PendingLine {
  mixDesignId: string;
  materialId: string;
}

/** What the home's pending items read: the setup facts plus names and lines. */
export interface PendingFacts {
  materials: readonly SetupMaterial[];
  prices: readonly SetupPrice[];
  mixDesigns: readonly PendingMixDesign[];
  lines: readonly PendingLine[];
}

/** How many need the fix, and the first names by name to show. */
export interface PendingItem {
  count: number;
  names: string[];
  /** The one that needs the fix when it is the only one, to open it; else null. */
  id: string | null;
}

/** "Necesita tu atención" (S5). A count of 0 shows no item. */
export interface PendingItems {
  /** Materials with no current price; up to 2 names. */
  materialsWithoutPrice: PendingItem;
  /** Active mix designs that use such a material; up to 1 name. */
  mixDesignsWithoutPrice: PendingItem;
}

const pendingItem = (
  entries: readonly { id: string; name: string }[],
  shown: number,
): PendingItem => ({
  count: entries.length,
  names: sortedCopy(
    entries.map((entry) => entry.name),
    (a, b) => a.localeCompare(b, 'es-MX'),
  ).slice(0, shown),
  id: entries.length === 1 ? (entries[0]?.id ?? null) : null,
});

/** The home's pending items as of `today` (the device's local date). */
export const pendingItems = (
  facts: PendingFacts,
  today: string,
): PendingItems => {
  const priced = pricedMaterialIds(facts.prices, today);
  const unpriced = facts.materials.filter((m) => !priced.has(m.id));
  const unpricedIds = new Set(unpriced.map((m) => m.id));
  const affected = new Set(
    facts.lines
      .filter((line) => unpricedIds.has(line.materialId))
      .map((line) => line.mixDesignId),
  );
  const mixes = facts.mixDesigns.filter(
    (mix) => mix.archivedAt === null && affected.has(mix.id),
  );
  return {
    materialsWithoutPrice: pendingItem(unpriced, 2),
    mixDesignsWithoutPrice: pendingItem(mixes, 1),
  };
};

/** The step the owner's data is at, as of `today` (the device's local date). */
export const setupStep = (facts: SetupFacts, today: string): SetupProgress =>
  setupProgress(setupSummary(facts, today));

/**
 * Whether "Siguiente" is enabled: a step needs what the next one uses. Prices
 * and mix designs need a material; a material may stay without a price (S12);
 * finishing needs an active mix design.
 */
const READY: Record<SetupStep, (summary: SetupSummary) => boolean> = {
  materials: (summary) => summary.materialCount > 0,
  prices: (summary) => summary.materialCount > 0,
  mixDesigns: (summary) => summary.activeMixDesignCount > 0,
};

export const canAdvance = (step: SetupStep, summary: SetupSummary): boolean =>
  READY[step](summary);

/** Whether a step's data is there, for its check mark. */
const COMPLETE: Record<SetupStep, (summary: SetupSummary) => boolean> = {
  materials: (summary) => summary.materialCount > 0,
  prices: (summary) =>
    summary.materialCount > 0 && summary.withoutPriceCount === 0,
  mixDesigns: (summary) => summary.activeMixDesignCount > 0,
};

const NEXT: Record<SetupStep, SetupView> = {
  materials: 'prices',
  prices: 'mixDesigns',
  mixDesigns: 'done',
};

const PREVIOUS: Record<SetupStep, SetupStep | null> = {
  materials: null,
  prices: 'materials',
  mixDesigns: 'prices',
};

export const nextView = (step: SetupStep): SetupView => NEXT[step];

/** The step before, or null on the first one, where going back leaves. */
export const previousStep = (step: SetupStep): SetupStep | null =>
  PREVIOUS[step];

/** Where the wizard opens: the derived step, or "Configuración lista". */
export const initialView = (progress: SetupProgress): SetupView =>
  progress === 'complete' ? 'done' : progress;

/** N in "Paso N de 3". */
export const stepNumber = (step: SetupStep): number =>
  SETUP_STEPS.indexOf(step) + 1;

/** Each step's mark: the viewed one is current, one whose data is there is done. */
export const stepMarks = (
  summary: SetupSummary,
  view: SetupView,
): Record<SetupStep, StepMark> => {
  const mark = (step: SetupStep): StepMark => {
    if (step === view) {
      return 'current';
    }
    return COMPLETE[step](summary) ? 'done' : 'pending';
  };
  return {
    materials: mark('materials'),
    prices: mark('prices'),
    mixDesigns: mark('mixDesigns'),
  };
};
