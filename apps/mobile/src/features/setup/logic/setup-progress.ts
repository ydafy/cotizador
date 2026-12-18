import { currentPrice } from '@/shared/dated-prices';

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
