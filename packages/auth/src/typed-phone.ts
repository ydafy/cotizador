// What a typed or pasted number may hold. Without this check, dropping
// everything but the digits would let a typo such as "...0001x" pass.
const PHONE_CHARACTERS = /^\(?\+?[\d\s()./\p{Pd}]+$/u;
// Direction marks that contacts add around a copied number.
const INVISIBLE = /\p{Cf}/gu;
// The mobile prefixes that Mexico retired in 2019, still saved in contacts and
// used by WhatsApp: +52 1, 044 and 045 before the 10 digits; and a 52 typed
// without its +.
const MEXICAN_PREFIX = /^(?:\+?521|04[45]|52)(?=\d{10}$)/;

/**
 * What both apps do to a typed phone number before each one judges it: the
 * digits, with a leading + when it was typed, and +52 in the place of an old
 * Mexican mobile prefix or of a 52 without its +. Null when the text holds
 * letters, symbols or nothing. It does not check the length: the mobile app
 * does that with libphonenumber-js and the panel by the shape of the number.
 */
export const readTypedPhone = (input: string): string | null => {
  const typed = input.replace(INVISIBLE, '').trim();
  if (!PHONE_CHARACTERS.test(typed)) {
    return null;
  }
  return typed.replace(/[^\d+]/g, '').replace(MEXICAN_PREFIX, '+52');
};
