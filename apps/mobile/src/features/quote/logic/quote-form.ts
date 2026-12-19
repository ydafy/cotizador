// The seller's quote form (odd/tasks/seller-quote.md, S8): what the seller
// typed, and what is complete or missing. No price, formula, waste % or truck
// count (S2, S3, S5, S6). Nothing here rounds a volume: the seller picks one of
// the 0.5 m³ steps that `halfStepOptions` offers (S4).

import type { MixDesign } from './mix-design';
import {
  calculateSlabVolume,
  halfStepOptions,
  parseDirectVolume,
  type DimensionError,
  type DirectVolumeError,
  type ExactVolume,
  type SlabField,
  type SlabInput,
} from './volume';

export type VolumeMode = 'direct' | 'slab';

const SLAB_FIELDS: readonly SlabField[] = ['lengthM', 'widthM', 'thicknessCm'];
/** Which offered 0.5 m³ step the seller quotes when a slab falls between two. */
export type SlabStep = 'below' | 'above';

/** The optional services, in the order the screen lists them. */
export const SERVICES = ['pumping', 'fiber', 'waterproofing'] as const;
export type Service = (typeof SERVICES)[number];

/** The sections a quote needs, in screen order. Services are optional. */
export const REQUIRED_SECTIONS = ['mixDesign', 'volume', 'distance'] as const;
export type RequiredSection = (typeof REQUIRED_SECTIONS)[number];
export type QuoteSection = RequiredSection | 'services';

export interface QuoteForm {
  mixDesign: MixDesign | null;
  volumeMode: VolumeMode;
  /** Typed m³, kept when the seller switches to the slab and back. */
  directVolume: string;
  /** Typed slab dimensions, kept when the seller switches to direct m³. */
  slab: SlabInput;
  slabStep: SlabStep;
  services: Record<Service, boolean>;
  distanceKm: string;
}

/**
 * A new quote. The slab preselects the step above, as artboard 03 does; the
 * seller sees the exact volume and both steps, and can pick the one below (S4).
 */
export const EMPTY_QUOTE_FORM: QuoteForm = {
  mixDesign: null,
  volumeMode: 'direct',
  directVolume: '',
  slab: { lengthM: '', widthM: '', thicknessCm: '' },
  slabStep: 'above',
  services: { pumping: false, fiber: false, waterproofing: false },
  distanceKm: '',
};

export type QuoteFormAction =
  | { type: 'chooseMixDesign'; mixDesign: MixDesign }
  | { type: 'setVolumeMode'; mode: VolumeMode }
  | { type: 'setDirectVolume'; text: string }
  | { type: 'setSlabField'; field: SlabField; text: string }
  | { type: 'chooseSlabStep'; step: SlabStep }
  | { type: 'setService'; service: Service; on: boolean }
  | { type: 'setDistance'; text: string };

export const quoteFormReducer = (
  form: QuoteForm,
  action: QuoteFormAction,
): QuoteForm => {
  switch (action.type) {
    case 'chooseMixDesign':
      return { ...form, mixDesign: action.mixDesign };
    case 'setVolumeMode':
      return { ...form, volumeMode: action.mode };
    case 'setDirectVolume':
      return { ...form, directVolume: action.text };
    case 'setSlabField':
      return { ...form, slab: { ...form.slab, [action.field]: action.text } };
    case 'chooseSlabStep':
      return { ...form, slabStep: action.step };
    case 'setService':
      return {
        ...form,
        services: { ...form.services, [action.service]: action.on },
      };
    case 'setDistance':
      return { ...form, distanceKm: action.text };
    default: {
      const unknown: never = action;
      return unknown;
    }
  }
};

/** Why the offered steps look as they do, for the hint below them. */
export type SlabStepHint = 'exact' | 'belowHalf' | 'choose';

export interface SlabReading {
  exact: ExactVolume;
  options: ExactVolume[];
  hint: SlabStepHint;
}

export type VolumeReading =
  | { status: 'ready'; quoted: ExactVolume; slab: SlabReading | null }
  | {
      status: 'missing';
      /** Null while the field is blank: blank is pending, not an error. */
      directError: Exclude<DirectVolumeError, 'empty'> | null;
      slabErrors: Partial<Record<SlabField, Exclude<DimensionError, 'empty'>>>;
    };

const stepHint = (exact: ExactVolume, options: ExactVolume[]): SlabStepHint => {
  if (options.length > 1) {
    return 'choose';
  }
  return options[0]?.mm3 === exact.mm3 ? 'exact' : 'belowHalf';
};

/** The volume the seller quotes, read from the mode they chose. */
export const readVolume = (form: QuoteForm): VolumeReading => {
  if (form.volumeMode === 'direct') {
    const result = parseDirectVolume(form.directVolume);
    if (result.ok) {
      return { status: 'ready', quoted: result.volume, slab: null };
    }
    return {
      status: 'missing',
      directError: result.error === 'empty' ? null : result.error,
      slabErrors: {},
    };
  }
  const result = calculateSlabVolume(form.slab);
  if (!result.ok) {
    const slabErrors: Partial<
      Record<SlabField, Exclude<DimensionError, 'empty'>>
    > = {};
    for (const field of SLAB_FIELDS) {
      const error = result.errors[field];
      if (error !== undefined && error !== 'empty') {
        slabErrors[field] = error;
      }
    }
    return { status: 'missing', directError: null, slabErrors };
  }
  const options = halfStepOptions(result.volume);
  const [below, above] = options;
  const quoted =
    above !== undefined && form.slabStep === 'above' ? above : below;
  if (quoted === undefined) {
    // halfStepOptions always offers at least one step.
    return { status: 'missing', directError: null, slabErrors: {} };
  }
  return {
    status: 'ready',
    quoted,
    slab: {
      exact: result.volume,
      options,
      hint: stepHint(result.volume, options),
    },
  };
};

/**
 * Why a typed distance is refused. For now a distance is a positive whole
 * number of km: input validation only, not a pricing rule. How flete uses it
 * is open in #15, question 4.
 */
export type DistanceError = 'notAWholeNumber' | 'zero';

export type DistanceReading =
  | { status: 'ready'; km: string }
  | { status: 'missing'; error: DistanceError | null };

const WHOLE_NUMBER = /^\d+$/;

export const readDistance = (text: string): DistanceReading => {
  const trimmed = text.trim();
  if (trimmed === '') {
    return { status: 'missing', error: null };
  }
  if (!WHOLE_NUMBER.test(trimmed)) {
    return { status: 'missing', error: 'notAWholeNumber' };
  }
  const km = BigInt(trimmed);
  return km === 0n
    ? { status: 'missing', error: 'zero' }
    : { status: 'ready', km: km.toString() };
};

/** The services that are on, in screen order. */
export const selectedServices = (form: QuoteForm): Service[] =>
  SERVICES.filter((service) => form.services[service]);

export interface QuoteProgress {
  /** A section is done when it has a valid value; services once one is on. */
  done: Record<QuoteSection, boolean>;
  /** The required sections still missing, in screen order. Never services. */
  missing: RequiredSection[];
}

export const quoteProgress = (form: QuoteForm): QuoteProgress => {
  const done: Record<QuoteSection, boolean> = {
    mixDesign: form.mixDesign !== null,
    volume: readVolume(form).status === 'ready',
    services: selectedServices(form).length > 0,
    distance: readDistance(form.distanceKm).status === 'ready',
  };
  return {
    done,
    missing: REQUIRED_SECTIONS.filter((section) => !done[section]),
  };
};
