// The text of the quote summary, built from the es-MX strings. It shows what
// the seller chose and never a price (S2, S3): the total says "Precio
// pendiente" on the screen.

import type { TFunction } from 'i18next';

import { displayDecimal, type MixDesign } from './mix-design';
import {
  quoteProgress,
  readDistance,
  readVolume,
  selectedServices,
  type QuoteForm,
  type QuoteSection,
  type RequiredSection,
} from './quote-form';
import type { DimensionError, SlabField } from './volume';

type T = TFunction;

const SEPARATOR = ' · ';

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/**
 * "Falta: <next missing item> · <n> datos", or only the item when one remains;
 * null when nothing is missing (S8).
 */
export const missingLine = (
  t: T,
  missing: readonly RequiredSection[],
): string | null => {
  const [next] = missing;
  if (next === undefined) {
    return null;
  }
  const item = t(`quote.summary.missingItems.${next}`);
  return missing.length === 1
    ? t('quote.summary.missingOne', { item })
    : t('quote.summary.missingMany', { item, remaining: missing.length });
};

/** The quoted volume and the mix design, such as "2 m³ · f'c 250". */
export const summaryHeadline = (t: T, form: QuoteForm): string => {
  const volume = readVolume(form);
  return capitalize(
    [
      volume.status === 'ready'
        ? t('quote.volume.value', { m3: volume.quoted.m3 })
        : t('quote.summary.noVolume'),
      form.mixDesign ? form.mixDesign.name : t('quote.summary.noMixDesign'),
    ].join(SEPARATOR),
  );
};

/** The services and the distance, such as "Bombeo · Fibra · 12 km". */
export const summaryDetails = (t: T, form: QuoteForm): string => {
  const services = selectedServices(form);
  const distance = readDistance(form.distanceKm);
  const parts = [
    services.length > 0
      ? services
          .map((service) => t(`quote.services.${service}`))
          .join(SEPARATOR)
      : t('quote.services.none'),
  ];
  if (distance.status === 'ready') {
    parts.push(t('quote.distance.value', { km: distance.km }));
  }
  return parts.join(SEPARATOR);
};

export interface RecapRow {
  key: QuoteSection;
  label: string;
  /** Null when a required section is missing; the sheet says "Falta". */
  value: string | null;
  note: string | null;
}

/** The rows of the customer summary sheet, in screen order. */
export const recapRows = (t: T, form: QuoteForm): RecapRow[] => {
  const volume = readVolume(form);
  const distance = readDistance(form.distanceKm);
  const services = selectedServices(form);
  const progress = quoteProgress(form);
  return [
    {
      key: 'mixDesign',
      label: t('quote.recap.mixDesign'),
      value: form.mixDesign
        ? t('quote.mixDesign.recap', {
            name: form.mixDesign.name,
            slump: displayDecimal(form.mixDesign.slumpCm),
          })
        : null,
      note: null,
    },
    {
      key: 'volume',
      label: t('quote.recap.volume'),
      value:
        volume.status === 'ready'
          ? t('quote.volume.value', { m3: volume.quoted.m3 })
          : null,
      note:
        volume.status === 'ready' && volume.slab
          ? t('quote.recap.slabNote', { m3: volume.slab.exact.m3 })
          : null,
    },
    {
      key: 'services',
      label: t('quote.recap.services'),
      value: progress.done.services
        ? services
            .map((service) => t(`quote.services.${service}`))
            .join(SEPARATOR)
        : t('quote.services.noneRecap'),
      note: null,
    },
    {
      key: 'distance',
      label: t('quote.recap.distance'),
      value:
        distance.status === 'ready'
          ? t('quote.distance.value', { km: distance.km })
          : null,
      note: null,
    },
  ];
};

/** "f'c 250 · Rev. 14 cm · TMA 19 mm": what tells two designs apart. */
export const mixDesignCaption = (t: T, design: MixDesign): string =>
  t('quote.mixDesign.caption', {
    strength: displayDecimal(design.strengthKgCm2),
    slump: displayDecimal(design.slumpCm),
    maxAggregateSize: displayDecimal(design.maxAggregateSizeMm),
  });

const SLAB_FIELDS: readonly SlabField[] = ['lengthM', 'widthM', 'thicknessCm'];

const slabErrorText = (
  t: T,
  field: SlabField,
  error: Exclude<DimensionError, 'empty'>,
): string => {
  switch (error) {
    case 'notANumber':
      return t('quote.volume.slabErrors.notANumber');
    case 'zero':
      return t('quote.volume.slabErrors.zero');
    case 'tooManyDecimals':
      return field === 'thicknessCm'
        ? t('quote.volume.slabErrors.tooManyDecimalsCm')
        : t('quote.volume.slabErrors.tooManyDecimalsM');
    default: {
      const unknown: never = error;
      return unknown;
    }
  }
};

/** One line under the slab fields, such as "Largo: usa hasta 3 decimales." */
export const slabErrorLine = (
  t: T,
  errors: Partial<Record<SlabField, Exclude<DimensionError, 'empty'>>>,
): string | null => {
  const parts = SLAB_FIELDS.flatMap((field) => {
    const error = errors[field];
    return error
      ? [
          t('quote.volume.slabError', {
            field: t(`quote.volume.${field}`),
            message: slabErrorText(t, field, error),
          }),
        ]
      : [];
  });
  return parts.length > 0 ? parts.join(' ') : null;
};
