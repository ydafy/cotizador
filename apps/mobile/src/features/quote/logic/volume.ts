// Exact concrete volumes for the seller quote (odd/tasks/seller-quote.md, S1.2
// and S4). Every value is an integer of mm or mm³ in BigInt, never a float
// (ADR 0004). This module never rounds: the seller picks the 0.5 m³ step.

/** A volume as an exact count of mm³ and its m³ decimal string for display. */
export type ExactVolume = { mm3: bigint; m3: string };

/** Why a direct m³ entry is invalid: a code, not UI copy. */
export type DirectVolumeError = 'empty' | 'notANumber' | 'zero' | 'notHalfStep';

export type DirectVolumeResult =
  { ok: true; volume: ExactVolume } | { ok: false; error: DirectVolumeError };

/** The slab fields as typed: length and width in m, thickness in cm. */
export type SlabField = 'lengthM' | 'widthM' | 'thicknessCm';
export type SlabInput = Record<SlabField, string>;

/** Why a slab field is invalid: a code, not UI copy. */
export type DimensionError =
  'empty' | 'notANumber' | 'zero' | 'tooManyDecimals';

export type SlabVolumeResult =
  | { ok: true; volume: ExactVolume }
  | { ok: false; errors: Partial<Record<SlabField, DimensionError>> };

const MM3_PER_M3 = 1_000_000_000n;
const HALF_STEP_MM3 = MM3_PER_M3 / 2n;
// How many decimals of each unit reach whole millimetres.
const MM_DECIMALS: Record<SlabField, number> = {
  lengthM: 3,
  widthM: 3,
  thicknessCm: 1,
};
const DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

/** A typed decimal as `units / 10^scale`, with trailing zeros dropped. */
type Decimal = { units: bigint; scale: number };

const parseDecimal = (input: string): Decimal | 'empty' | 'notANumber' => {
  const text = input.trim();
  if (text === '') {
    return 'empty';
  }
  if (!DECIMAL.test(text)) {
    return 'notANumber';
  }
  const [whole = '', fraction = ''] = text.split('.');
  const digits = fraction.replace(/0+$/, '');
  return {
    units: BigInt(`${whole}${digits}` || '0'),
    scale: digits.length,
  };
};

const pow10 = (exponent: number) => 10n ** BigInt(exponent);

const formatM3 = (mm3: bigint): string => {
  const whole = mm3 / MM3_PER_M3;
  const fraction = (mm3 % MM3_PER_M3)
    .toString()
    .padStart(9, '0')
    .replace(/0+$/, '');
  return fraction === '' ? whole.toString() : `${whole}.${fraction}`;
};

const volumeOf = (mm3: bigint): ExactVolume => ({ mm3, m3: formatM3(mm3) });

/** Reads a volume the seller typed in m³: above zero, in 0.5 m³ steps. */
export const parseDirectVolume = (input: string): DirectVolumeResult => {
  const decimal = parseDecimal(input);
  if (typeof decimal === 'string') {
    return { ok: false, error: decimal };
  }
  if (decimal.units === 0n) {
    return { ok: false, error: 'zero' };
  }
  // units / 10^scale is a multiple of 1/2 when 2 × units divides by 10^scale.
  const halves = (2n * decimal.units) / pow10(decimal.scale);
  if (halves * pow10(decimal.scale) !== 2n * decimal.units) {
    return { ok: false, error: 'notHalfStep' };
  }
  return { ok: true, volume: volumeOf(halves * HALF_STEP_MM3) };
};

const parseDimensionMm = (
  input: string,
  field: SlabField,
): bigint | DimensionError => {
  const decimal = parseDecimal(input);
  if (typeof decimal === 'string') {
    return decimal;
  }
  if (decimal.scale > MM_DECIMALS[field]) {
    return 'tooManyDecimals';
  }
  if (decimal.units === 0n) {
    return 'zero';
  }
  return decimal.units * pow10(MM_DECIMALS[field] - decimal.scale);
};

/** The exact volume of a slab, or the error of each invalid field. */
export const calculateSlabVolume = (input: SlabInput): SlabVolumeResult => {
  const errors: Partial<Record<SlabField, DimensionError>> = {};
  let mm3 = 1n;
  for (const field of ['lengthM', 'widthM', 'thicknessCm'] as const) {
    const mm = parseDimensionMm(input[field], field);
    if (typeof mm === 'bigint') {
      mm3 *= mm;
    } else {
      errors[field] = mm;
    }
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, volume: volumeOf(mm3) };
};

/**
 * The 0.5 m³ steps the seller can choose for an exact volume (S4): the volume
 * itself when it is a step, 0.5 m³ below that, else the steps below and above.
 * It picks no default; the screen decides what is preselected.
 */
export const halfStepOptions = (volume: ExactVolume): ExactVolume[] => {
  const below = (volume.mm3 / HALF_STEP_MM3) * HALF_STEP_MM3;
  if (below === volume.mm3) {
    return [volumeOf(below)];
  }
  if (below === 0n) {
    return [volumeOf(HALF_STEP_MM3)];
  }
  return [volumeOf(below), volumeOf(below + HALF_STEP_MM3)];
};
