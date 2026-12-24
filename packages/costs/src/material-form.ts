import {
  MATERIAL_KINDS,
  newMaterialInput,
  QUANTITY_UNITS,
  type MaterialKind,
  type NewMaterialInput,
  type QuantityUnit,
} from '@cotizador/contracts/materials';
import { z } from 'zod';

import { ungroupThousands } from './amounts';

// The contract's values and types that the form's fields need, for an app that
// does not depend on the contracts.
export {
  MATERIAL_KINDS,
  QUANTITY_UNITS,
  type NewMaterialInput,
} from '@cotizador/contracts/materials';

/** The messages of the form's fields: the keys under materials.formErrors in es-MX.json. */
export const MATERIAL_FIELD_ERRORS = [
  'nameRequired',
  'kindRequired',
  'unitRequired',
  'densityFormat',
  'densityTooManyDecimals',
  'densityNotPositive',
  'unknownField',
] as const;
export type MaterialFieldError = (typeof MATERIAL_FIELD_ERRORS)[number];

/** What the fields hold while the owner types; '' is "not chosen yet". */
export interface MaterialFormValues {
  name: string;
  kind: MaterialKind | '';
  quantityUnit: QuantityUnit | '';
  density: string;
}

/** The form with nothing chosen: the owner picks the kind and the unit. */
export const EMPTY_MATERIAL_FORM: MaterialFormValues = {
  name: '',
  kind: '',
  quantityUnit: '',
  density: '',
};

// The contract's issue codes (packages/contracts) as this form's fields and
// messages.
const FIELD_BY_PATH = new Map<PropertyKey, keyof MaterialFormValues>([
  ['name', 'name'],
  ['kind', 'kind'],
  ['quantity_unit', 'quantityUnit'],
  ['density_kg_per_m3', 'density'],
]);

const MESSAGE_BY_CODE: Record<string, MaterialFieldError> = {
  name_blank: 'nameRequired',
  name_not_string: 'nameRequired',
  material_kind_invalid: 'kindRequired',
  quantity_unit_invalid: 'unitRequired',
  decimal_format: 'densityFormat',
  decimal_not_string: 'densityFormat',
  decimal_too_many_decimals: 'densityTooManyDecimals',
  decimal_not_positive: 'densityNotPositive',
};

const fieldFor = (key: PropertyKey | undefined): keyof MaterialFormValues =>
  (key === undefined ? undefined : FIELD_BY_PATH.get(key)) ?? 'name';

/**
 * The new material form (S3): the typed values become the insert body through
 * the shared contract, so the density reaches the database as exact text.
 */
export const materialFormSchema = z
  .object({
    name: z.string(),
    // '' is "not chosen yet"; the contract below says which field is missing.
    kind: z.enum([...MATERIAL_KINDS, '']),
    quantityUnit: z.enum([...QUANTITY_UNITS, '']),
    density: z.string(),
  })
  .transform((values, context): NewMaterialInput => {
    const density = ungroupThousands(values.density);
    const parsed = newMaterialInput.safeParse({
      name: values.name,
      kind: values.kind,
      quantity_unit: values.quantityUnit,
      density_kg_per_m3: density === '' ? null : density,
    });
    if (parsed.success) {
      return parsed.data;
    }
    for (const issue of parsed.error.issues) {
      context.addIssue({
        code: 'custom',
        path: [fieldFor(issue.path[0])],
        message: MESSAGE_BY_CODE[issue.message] ?? 'unknownField',
      });
    }
    return z.NEVER;
  });

const fieldError = z.enum(MATERIAL_FIELD_ERRORS);

/** The copy key for a field's message, or null when the field is valid. */
export const materialFieldError = (
  message: string | undefined,
): MaterialFieldError | null => {
  if (message === undefined) {
    return null;
  }
  const parsed = fieldError.safeParse(message);
  return parsed.success ? parsed.data : 'unknownField';
};
