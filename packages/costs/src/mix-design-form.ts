import type { QuantityUnit } from '@cotizador/contracts/materials';
import {
  mixDesignInput,
  type MixDesignInput,
} from '@cotizador/contracts/mix-designs';
import { z } from 'zod';

import { ungroupThousands } from './amounts';
import type { MixDesign, MixDesignLine } from './mix-design-rows';

// The contract's values and types that the form's fields need, for an app that
// does not depend on the contracts.
export {
  MIX_DESIGN_MAX_LINES,
  type MixDesignInput,
} from '@cotizador/contracts/mix-designs';

/** The messages of the form's fields: the keys under mixDesigns.formErrors in es-MX.json. */
export const MIX_DESIGN_FIELD_ERRORS = [
  'nameRequired',
  'numberRequired',
  'numberFormat',
  'wholeNumber',
  'oneDecimal',
  'threeDecimals',
  'notPositive',
  'linesEmpty',
  'duplicateMaterial',
  'unknownField',
] as const;
export type MixDesignFieldError = (typeof MIX_DESIGN_FIELD_ERRORS)[number];

/** One line while the owner types: the material and its quantity per m³. */
export interface MixLineValues {
  materialId: string;
  quantity: string;
}

/** What the fields hold while the owner types. */
export interface MixDesignFormValues {
  name: string;
  /** f'c in kg/cm², as typed. */
  strength: string;
  /** Slump in cm, as typed. */
  slump: string;
  /** Maximum aggregate size in mm, as typed. */
  maxAggregateSize: string;
  lines: MixLineValues[];
}

/** A new mix design: nothing typed and no lines. */
export const EMPTY_MIX_DESIGN_FORM: MixDesignFormValues = {
  name: '',
  strength: '',
  slump: '',
  maxAggregateSize: '',
  lines: [],
};

/**
 * The form filled from a saved mix design, to edit it, or to duplicate it
 * under `name` (S5).
 */
export const mixDesignFormValues = (
  mix: Pick<
    MixDesign,
    'name' | 'strengthKgCm2' | 'slumpCm' | 'maxAggregateSizeMm'
  >,
  lines: readonly Pick<MixDesignLine, 'materialId' | 'quantityPerM3'>[],
  name: string = mix.name,
): MixDesignFormValues => ({
  name,
  strength: mix.strengthKgCm2,
  slump: mix.slumpCm,
  maxAggregateSize: mix.maxAggregateSizeMm,
  lines: lines.map((line) => ({
    materialId: line.materialId,
    quantity: line.quantityPerM3,
  })),
});

type NumberField = 'strength' | 'slump' | 'maxAggregateSize' | 'quantity';

// The contract's scale per field (packages/contracts/src/mix-designs.ts).
const TOO_MANY_DECIMALS: Record<NumberField, MixDesignFieldError> = {
  strength: 'wholeNumber',
  slump: 'oneDecimal',
  maxAggregateSize: 'oneDecimal',
  quantity: 'threeDecimals',
};

const HEADER_FIELD = new Map<PropertyKey, Exclude<NumberField, 'quantity'>>([
  ['strength_kg_cm2', 'strength'],
  ['slump_cm', 'slump'],
  ['max_aggregate_size_mm', 'maxAggregateSize'],
]);

// The contract's issue codes as this form's messages, for a number field.
const numberMessage = (
  field: NumberField,
  typed: string,
  code: string,
): MixDesignFieldError => {
  if (typed.trim() === '') {
    return 'numberRequired';
  }
  switch (code) {
    case 'decimal_format':
    case 'decimal_not_string':
      return 'numberFormat';
    case 'decimal_too_many_decimals':
      return TOO_MANY_DECIMALS[field];
    case 'decimal_not_positive':
      return 'notPositive';
    default:
      return 'unknownField';
  }
};

/**
 * Where a contract issue shows on the form and what it says. A line's
 * problems show under its quantity, the one field a line has.
 */
const formIssue = (
  values: MixDesignFormValues,
  issue: z.core.$ZodIssue,
): { path: (string | number)[]; message: MixDesignFieldError } => {
  const [key, index] = issue.path;
  if (key === 'name') {
    return { path: ['name'], message: 'nameRequired' };
  }
  const header = HEADER_FIELD.get(key ?? '');
  if (header) {
    return {
      path: [header],
      message: numberMessage(header, values[header], issue.message),
    };
  }
  if (key === 'lines' && typeof index === 'number') {
    const path = ['lines', index, 'quantity'];
    if (issue.message === 'mix_design_duplicate_material') {
      return { path, message: 'duplicateMaterial' };
    }
    return {
      path,
      message: numberMessage(
        'quantity',
        values.lines[index]?.quantity ?? '',
        issue.message,
      ),
    };
  }
  if (key === 'lines' && issue.message === 'mix_design_lines_empty') {
    return { path: ['lines'], message: 'linesEmpty' };
  }
  return {
    path: [typeof key === 'string' ? key : 'name'],
    message: 'unknownField',
  };
};

/**
 * The mix design form (S5): the typed values become the save input through
 * the shared contract (mixDesignInput), so the name is trimmed and every
 * number reaches the database as exact text. Each line carries the unit its
 * material shows in the form (`unitOf`), the one the owner typed the quantity
 * in; save_mix_design refuses it when the material's unit changed since.
 */
export const mixDesignFormSchema = (
  unitOf: (materialId: string) => QuantityUnit | undefined,
) =>
  z
    .object({
      name: z.string(),
      strength: z.string(),
      slump: z.string(),
      maxAggregateSize: z.string(),
      lines: z.array(
        z.object({ materialId: z.string(), quantity: z.string() }),
      ),
    })
    .transform((values, context): MixDesignInput => {
      const parsed = mixDesignInput.safeParse({
        name: values.name,
        strength_kg_cm2: ungroupThousands(values.strength),
        slump_cm: ungroupThousands(values.slump),
        max_aggregate_size_mm: ungroupThousands(values.maxAggregateSize),
        lines: values.lines.map((line) => ({
          material_id: line.materialId,
          quantity_per_m3: ungroupThousands(line.quantity),
          quantity_unit: unitOf(line.materialId),
        })),
      });
      if (parsed.success) {
        return parsed.data;
      }
      for (const issue of parsed.error.issues) {
        const { path, message } = formIssue(values, issue);
        context.addIssue({ code: 'custom', path, message });
      }
      return z.NEVER;
    });

const fieldError = z.enum(MIX_DESIGN_FIELD_ERRORS);

/** The copy key for a field's message, or null when the field is valid. */
export const mixDesignFieldError = (
  message: string | undefined,
): MixDesignFieldError | null => {
  if (message === undefined) {
    return null;
  }
  const parsed = fieldError.safeParse(message);
  return parsed.success ? parsed.data : 'unknownField';
};
