import {
  newMaterialPriceInput,
  PURCHASE_UNITS,
  type MaterialId,
  type NewMaterialPriceInput,
  type PurchaseUnit,
} from '@cotizador/contracts/materials';
import { z } from 'zod';

import {
  parsePesosToCents,
  ungroupThousands,
  type PesosError,
} from './amounts';
import { parseTypedDate, typedDate } from './local-date';

// The contract's values and types that the form's fields need, for an app that
// does not depend on the contracts.
export {
  EARLIEST_PRICE_DATE,
  materialId,
  PURCHASE_UNITS,
  type MaterialId,
  type NewMaterialPriceInput,
} from '@cotizador/contracts/materials';

/** The messages of the form's fields: the keys under materials.priceFormErrors in es-MX.json. */
export const PRICE_FIELD_ERRORS = [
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
  'dateTooEarly',
  'unknownField',
] as const;
export type PriceFieldError = (typeof PRICE_FIELD_ERRORS)[number];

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
  decimal_not_string: 'bagKgRequired',
  decimal_format: 'bagKgFormat',
  decimal_too_many_decimals: 'bagKgTooManyDecimals',
  decimal_not_positive: 'bagKgNotPositive',
  valid_from_invalid: 'dateInvalid',
  valid_from_too_early: 'dateTooEarly',
};

/**
 * The new price form (S4) for one material: typed pesos become exact cents,
 * the typed date an ISO date, and the shared contract checks the rest. The
 * bag kg goes only with a bag, as exact text. Every wrong field is told at
 * once.
 */
export const priceFormSchema = (materialId: MaterialId) =>
  z
    .object({
      price: z.string(),
      // '' is "not chosen yet".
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
      const unit = values.purchaseUnit;
      if (unit === '') {
        context.addIssue({
          code: 'custom',
          path: ['purchaseUnit'],
          message: 'unitRequired' satisfies PriceFieldError,
        });
      }
      const validFrom = parseTypedDate(values.validFrom);
      const bagKg = ungroupThousands(values.bagKg);
      const parsed = newMaterialPriceInput.safeParse({
        material_id: materialId,
        // Placeholders that pass, so the other fields are still checked. The
        // contract looks at no field while it does not know the unit.
        price_before_iva_cents: price.ok ? price.cents : 0,
        purchase_unit: unit === '' ? 'kg' : unit,
        bag_kg: unit === 'bag' ? (bagKg === '' ? undefined : bagKg) : null,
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
      return parsed.success && price.ok && unit !== '' ? parsed.data : z.NEVER;
    });

const fieldError = z.enum(PRICE_FIELD_ERRORS);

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
