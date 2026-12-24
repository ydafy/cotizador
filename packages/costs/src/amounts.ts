// Money and quantities on screen (ADR 0004). Cents stay integers: they are
// split with BigInt, never divided as a float, and typed pesos become cents by
// joining digit strings, never through a JavaScript float.

const groupThousands = (digits: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Integer cents as Mexican pesos, such as `$3,450.00`. */
export const formatCents = (cents: number): string => {
  const value = BigInt(cents);
  const absolute = value < 0n ? -value : value;
  const pesos = (absolute / 100n).toString();
  const rest = (absolute % 100n).toString().padStart(2, '0');
  return `${value < 0n ? '-' : ''}$${groupThousands(pesos)}.${rest}`;
};

/** Why typed pesos are not a price. */
export type PesosError = 'required' | 'format' | 'tooManyDecimals' | 'tooLarge';

// Digits with optional thousands groups of three, then an optional point and
// at least one decimal: "3200.50", "3,200.50", "245".
const PESOS = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/;

/**
 * Typed pesos, such as "3,200.50" or "$245", as exact integer cents. Commas
 * group thousands only; a decimal comma, a sign or an exponent is `format`.
 */
export const parsePesosToCents = (
  typed: string,
): { ok: true; cents: number } | { ok: false; error: PesosError } => {
  const text = typed.trim().replace(/^\$\s*/, '');
  if (text === '') {
    return { ok: false, error: 'required' };
  }
  const match = PESOS.exec(text);
  if (!match) {
    return { ok: false, error: 'format' };
  }
  const integer = (match[1] ?? '').replaceAll(',', '');
  const fraction = match[2] ?? '';
  if (fraction.length > 2) {
    return { ok: false, error: 'tooManyDecimals' };
  }
  const cents = BigInt(`${integer}${fraction.padEnd(2, '0')}`);
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { ok: false, error: 'tooLarge' };
  }
  return { ok: true, cents: Number(cents) };
};

const DECIMAL_TEXT = /^(\d+)(\.\d+)?$/;

/**
 * An exact decimal kept as text, such as a density or the kg of a bag, with
 * its thousands grouped: "1550.125" is "1,550.125". Other text is unchanged.
 */
export const formatDecimalText = (text: string): string => {
  const match = DECIMAL_TEXT.exec(text);
  return match ? `${groupThousands(match[1] ?? '')}${match[2] ?? ''}` : text;
};

const GROUPED_DECIMAL = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * A typed decimal without the commas that group its thousands, the way
 * formatDecimalText() shows it: "1,550.125" is "1550.125". Any other text only
 * loses the spaces around it, so the contract still refuses a decimal comma
 * such as "12,5" or "0,350". "1,125" is always 1125, as in a price.
 */
export const ungroupThousands = (typed: string): string => {
  const text = typed.trim();
  return GROUPED_DECIMAL.test(text) ? text.replaceAll(',', '') : text;
};

/**
 * Whether two exact decimals kept as text are the same number: "50" and
 * "50.000" are. They compare as digits, never as floats (ADR 0004). Text that
 * is not a plain decimal is the same only when it is identical.
 */
export const sameDecimalText = (a: string, b: string): boolean =>
  plainDecimal(a) === plainDecimal(b);

/** A decimal without leading zeros or trailing decimal zeros. */
const plainDecimal = (text: string): string => {
  const match = DECIMAL_TEXT.exec(text);
  if (!match) {
    return text;
  }
  const integer = (match[1] ?? '').replace(/^0+(?=\d)/, '');
  return `${integer}${withoutTrailingZeros(match[2] ?? '')}`;
};

/**
 * The point and the digits after it, or nothing when they are all zeros. A
 * loop and not /0+$/, which starts again at each zero of a long text.
 */
const withoutTrailingZeros = (fraction: string): string => {
  let end = fraction.length;
  while (fraction[end - 1] === '0') {
    end -= 1;
  }
  return end > 1 ? fraction.slice(0, end) : '';
};

/**
 * Orders two exact decimals kept as text by their value, negative when `a` is
 * smaller. They compare as digits, never as floats (ADR 0004).
 */
export const compareDecimalText = (a: string, b: string): number => {
  const [integerA = '', fractionA = ''] = plainDecimal(a).split('.');
  const [integerB = '', fractionB = ''] = plainDecimal(b).split('.');
  // Without leading zeros, more digits is more; of the same length, digits
  // compare as text. The digits after the point always do.
  return (
    integerA.length - integerB.length ||
    compareDigits(integerA, integerB) ||
    compareDigits(fractionA, fractionB)
  );
};

const compareDigits = (a: string, b: string): number =>
  a === b ? 0 : a < b ? -1 : 1;
