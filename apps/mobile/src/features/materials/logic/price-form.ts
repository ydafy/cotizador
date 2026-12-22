import {
  newMaterialPriceInput,
  PURCHASE_UNITS,
  type MaterialId,
  type NewMaterialPriceInput,
  type PurchaseUnit,
} from '@cotizador/contracts/materials';
import { parsePesosToCents, type PesosError } from '@cotizador/costs/amounts';
import {
  localDateFromIso,
  localIsoDate,
  parseTypedDate,
  typedDate,
} from '@cotizador/costs/local-date';
import { z } from 'zod';

const fieldErrors = [
  'priceRequired',
  'priceFormat',
  'priceTooManyDecimals',
  'priceTooLarge',
  'unitRequired',
  'bagKgRequired',
  'bagKgFormat',
  'bagKgTooManyDecimals',
  'bagKgNotPositive',
  'dateInvalid',
] as const;

/** A field's message: a key under materials.priceForm.errors in es-MX. */
export type PriceFieldError = (typeof fieldErrors)[number] | 'unknownField';

/** What the fields hold while the owner types; '' is "not chosen yet". */
export interface PriceFormValues {
  /** Pesos as typed, such as "3,200.50". */
  price: string;
  purchaseUnit: PurchaseUnit | '';
  /** Read only when the unit is a bag. */
  bagKg: string;
  /** Day/month/year as typed, such as "18/12/2026". */
  validFrom: string;
}

/** The empty form, dated `today` (the device's local date, YYYY-MM-DD). */
export const emptyPriceForm = (today: string): PriceFormValues => ({
  price: '',
  purchaseUnit: '',
  bagKg: '',
  validFrom: typedDate(today),
});

const PRICE_ERRORS: Record<PesosError, PriceFieldError> = {
  required: 'priceRequired',
  format: 'priceFormat',
  tooManyDecimals: 'priceTooManyDecimals',
  tooLarge: 'priceTooLarge',
};

// The contract's issue codes (packages/contracts) as this form's fields and
// messages.
const FIELD_BY_PATH = new Map<PropertyKey, keyof PriceFormValues>([
  ['price_before_iva_cents', 'price'],
  ['purchase_unit', 'purchaseUnit'],
  ['bag_kg', 'bagKg'],
  ['valid_from', 'validFrom'],
]);

const MESSAGE_BY_CODE: Record<string, PriceFieldError> = {
  purchase_unit_invalid: 'unitRequired',
  decimal_not_string: 'bagKgRequired',
  decimal_format: 'bagKgFormat',
  decimal_too_many_decimals: 'bagKgTooManyDecimals',
  decimal_not_positive: 'bagKgNotPositive',
  valid_from_invalid: 'dateInvalid',
};

/**
 * The new price form (S4) for one material: typed pesos become exact cents,
 * the typed date an ISO date, and the shared contract checks the rest. The
 * bag kg goes only with a bag, as exact text.
 */
export const priceFormSchema = (materialId: MaterialId) =>
  z
    .object({
      price: z.string(),
      // '' is "not chosen yet"; the contract below says the unit is missing.
      purchaseUnit: z.enum([...PURCHASE_UNITS, '']),
      bagKg: z.string(),
      validFrom: z.string(),
    })
    .transform((values, context): NewMaterialPriceInput => {
      const price = parsePesosToCents(values.price);
      if (!price.ok) {
        context.addIssue({
          code: 'custom',
          path: ['price'],
          message: PRICE_ERRORS[price.error],
        });
      }
      const validFrom = parseTypedDate(values.validFrom);
      const bagKg = values.bagKg.trim();
      const parsed = newMaterialPriceInput.safeParse({
        material_id: materialId,
        // A placeholder that passes, so the other fields are still checked.
        price_before_iva_cents: price.ok ? price.cents : 0,
        purchase_unit: values.purchaseUnit,
        bag_kg:
          values.purchaseUnit === 'bag'
            ? bagKg === ''
              ? undefined
              : bagKg
            : null,
        valid_from: validFrom ?? '',
      });
      for (const issue of parsed.success ? [] : parsed.error.issues) {
        const field = FIELD_BY_PATH.get(issue.path[0] ?? '') ?? 'purchaseUnit';
        context.addIssue({
          code: 'custom',
          path: [field],
          message: MESSAGE_BY_CODE[issue.message] ?? 'unknownField',
        });
      }
      return parsed.success && price.ok ? parsed.data : z.NEVER;
    });

const fieldError = z.enum(fieldErrors);

/** The copy key for a field's message, or null when the field is valid. */
export const priceFieldError = (
  message: string | undefined,
): PriceFieldError | null => {
  if (message === undefined) {
    return null;
  }
  const parsed = fieldError.safeParse(message);
  return parsed.success ? parsed.data : 'unknownField';
};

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
