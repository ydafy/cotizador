import {
  localDateFromIso,
  localIsoDate,
  parseTypedDate,
  typedDate,
} from '@cotizador/costs/local-date';

/**
 * A date picked in the platform picker (S12) as the `validFrom` field holds
 * it, day/month/year on the device's calendar: a pick at 23:30 stays that day.
 */
export const pickedValidFrom = (date: Date): string =>
  typedDate(localIsoDate(date));

/**
 * The date the picker opens on: the one the field holds, or `today` (the
 * device's local date, YYYY-MM-DD) when it holds none.
 */
export const validFromPickerDate = (validFrom: string, today: string): Date =>
  localDateFromIso(parseTypedDate(validFrom) ?? today) ?? new Date();
