import { parsePhoneNumberFromString } from 'libphonenumber-js';

// The pilot is in Mexico: a number typed without a country code is +52.
const DEFAULT_COUNTRY = 'MX';
// The check of invitations.phone_e164 in supabase/schemas/10_companies.sql.
const E164 = /^\+[1-9][0-9]{7,14}$/;
// What a typed or pasted number may hold. The parser drops anything after the
// digits, so a typo such as "...0001x" would pass without this check.
const PHONE_CHARACTERS = /^\(?\+?[\d\s()./\p{Pd}]+$/u;
// Direction marks that contacts add around a copied number.
const INVISIBLE = /\p{Cf}/gu;
// The mobile prefixes that Mexico retired in 2019, still saved in contacts and
// used by WhatsApp: +52 1, 044 and 045 before the 10 digits.
const OLD_MEXICAN_PREFIX = /^(?:\+?521|04[45])(?=\d{10}$)/;

export type PhoneResult = { ok: true; e164: string } | { ok: false };

/**
 * Normalizes a typed phone number to E.164. It checks the length for the
 * country, not that the line exists: the local test numbers (+52 55 0000 00NN)
 * are not real lines, and the server's invitation check decides who enters.
 * It accepts the old Mexican mobile prefixes and refuses letters and symbols.
 * Anything but a string, such as a route parameter repeated in the URL, is
 * refused.
 */
export const parsePhone = (input: unknown): PhoneResult => {
  if (typeof input !== 'string') {
    return { ok: false };
  }
  const typed = input.replace(INVISIBLE, '').trim();
  if (!PHONE_CHARACTERS.test(typed)) {
    return { ok: false };
  }
  const digits = typed.replace(/[^\d+]/g, '');
  const phone = parsePhoneNumberFromString(
    digits.replace(OLD_MEXICAN_PREFIX, '+52'),
    DEFAULT_COUNTRY,
  );
  if (!phone?.isPossible()) {
    return { ok: false };
  }
  const e164 = phone.number;
  return E164.test(e164) ? { ok: true, e164 } : { ok: false };
};

/** An E.164 number grouped for reading, such as +52 55 0000 0001. */
export const formatPhone = (e164: string): string =>
  parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
