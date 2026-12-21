/**
 * The phone number of sign-in. The mobile app reads it with libphonenumber-js
 * (apps/mobile/src/shared/phone.ts); the panel has no such dependency, so this
 * reads the same entries by their shape: 10 digits are a Mexican number, and a
 * number with another country starts with + and its code. The server's
 * invitation check decides who enters, so this checks only the shape.
 */

// The pilot is in Mexico: a number typed without a country code is +52.
const MEXICO = '52';
const MEXICAN_DIGITS = 10;
// Separators a person types between digit groups.
const SEPARATORS = /[\s().-]/g;
// The check of invitations.phone_e164 in supabase/schemas/10_companies.sql.
const E164 = /^\+[1-9][0-9]{7,14}$/;
const MASK = '••••';

export type PhoneResult = { ok: true; e164: string } | { ok: false };

/** Normalizes a typed phone number to E.164, or refuses it. */
export const parsePhone = (input: string): PhoneResult => {
  const compact = input.trim().replace(SEPARATORS, '');
  if (/^\d+$/.test(compact)) {
    return compact.length === MEXICAN_DIGITS
      ? { ok: true, e164: `+${MEXICO}${compact}` }
      : { ok: false };
  }
  if (!E164.test(compact)) {
    return { ok: false };
  }
  // A Mexican number keeps its 10 digits after the country code.
  if (
    compact.startsWith(`+${MEXICO}`) &&
    compact.length !== 1 + MEXICO.length + MEXICAN_DIGITS
  ) {
    return { ok: false };
  }
  return { ok: true, e164: compact };
};

/**
 * The number as the code screen shows it, with the middle hidden in case
 * someone sees the screen (design/admin-desktop/01-entrar.html): +52 55 •••• 4821.
 * Without a country table, another country's number shows only its last 4 digits.
 */
export const maskPhone = (e164: string): string => {
  const last = e164.slice(-4);
  const isMexican =
    e164.startsWith(`+${MEXICO}`) &&
    e164.length === 1 + MEXICO.length + MEXICAN_DIGITS;
  if (!isMexican) {
    return `${MASK} ${last}`;
  }
  const area = e164.slice(1 + MEXICO.length, 3 + MEXICO.length);
  return `+${MEXICO} ${area} ${MASK} ${last}`;
};
