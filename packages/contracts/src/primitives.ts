// Number primitives of ADR 0004: money in integer cents, percentages in integer
// basis points, and physical quantities as exact decimals kept as strings. Issue
// messages are stable codes for code to match; the apps own the UI copy.
import { z } from 'zod';

/**
 * An amount of money in integer cents, within the safe integer range. It may be
 * negative, because a difference or an adjustment between two amounts can be.
 * A field that holds a price uses `nonNegativeCents`.
 */
export const cents = z.int({ error: 'cents_not_integer' }).brand<'Cents'>();
export type Cents = z.infer<typeof cents>;

/** Cents that are zero or more, such as a price. */
export const nonNegativeCents = z
  .int({ error: 'cents_not_integer' })
  .nonnegative({ error: 'cents_negative' })
  .brand<'Cents'>();

/**
 * A percentage in integer basis points (1% is 100). It may be negative and has
 * no bounds here: the partners set the ranges of each field that uses it.
 */
export const basisPoints = z
  .int({ error: 'basis_points_not_integer' })
  .brand<'BasisPoints'>();
export type BasisPoints = z.infer<typeof basisPoints>;

const DECIMAL_PATTERN = /^(\d+)(?:\.(\d+))?$/;

interface DecimalParts {
  integer: string;
  fraction: string;
}

// Splits a plain decimal into its digits without leading zeros in the integer
// part or trailing zeros in the fraction, so "007.250" gives "7" and "25".
function decimalParts(value: string): DecimalParts | undefined {
  const match = DECIMAL_PATTERN.exec(value);
  if (!match) return undefined;
  const integer = (match[1] ?? '').replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  return { integer, fraction };
}

function formatDecimal({ integer, fraction }: DecimalParts): string {
  return fraction === '' ? integer : `${integer}.${fraction}`;
}

export interface ExactDecimalOptions {
  /** The most significant digits allowed after the decimal point. */
  maxScale: number;
  /** Whether zero is a valid value. Negative values are never valid. */
  allowZero?: boolean;
}

/**
 * An exact, non-negative decimal parsed from a string such as "350", "0.5", or
 * "1.25". It never becomes a JavaScript number: the output is the same value as
 * a normalized string ("007.250" becomes "7.25"), ready for a Postgres `numeric`.
 * It rejects JavaScript numbers, signs, exponents, NaN, Infinity, a decimal
 * comma, and more significant decimals than `maxScale`. Trailing zeros after
 * the point are not significant, so "1.250" passes with a scale of 2.
 * Each unit brands its own schema, so a density never passes where a quantity
 * per m³ goes.
 */
export function exactDecimal({
  maxScale,
  allowZero = false,
}: ExactDecimalOptions) {
  if (!Number.isSafeInteger(maxScale) || maxScale < 0) {
    throw new RangeError(
      `maxScale must be a non-negative integer, got ${maxScale}`,
    );
  }
  return z
    .string({ error: 'decimal_not_string' })
    .trim()
    .superRefine((value, ctx) => {
      const parts = decimalParts(value);
      if (!parts) {
        ctx.addIssue({ code: 'custom', message: 'decimal_format' });
        return;
      }
      if (parts.fraction.length > maxScale) {
        ctx.addIssue({ code: 'custom', message: 'decimal_too_many_decimals' });
        return;
      }
      if (!allowZero && parts.integer === '0' && parts.fraction === '') {
        ctx.addIssue({ code: 'custom', message: 'decimal_not_positive' });
      }
    })
    .transform((value) => {
      // The refinement above rejected every value without parts.
      const parts = decimalParts(value);
      return parts ? formatDecimal(parts) : value;
    });
}
