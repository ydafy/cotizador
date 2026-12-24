/**
 * The typed numbers that the tests of both apps read, so the app and the panel
 * keep the same rule. Only tests import this module, so no build ships it.
 */
export interface PhoneCase {
  what: string;
  input: string;
  /** The number the sign-in uses, or null when it is refused. */
  e164: string | null;
}

const NUMBER = '+525512345678';

const accepted = (what: string, input: string, e164 = NUMBER): PhoneCase => ({
  what,
  input,
  e164,
});
const refused = (what: string, input: string): PhoneCase => ({
  what,
  input,
  e164: null,
});

export const PHONE_CASES: readonly PhoneCase[] = [
  accepted('10 digits', '5512345678'),
  accepted('a local test number', '55 0000 0001', '+525500000001'),
  accepted('spaces', '55 1234 5678'),
  accepted('spaces around it', '  5512345678 '),
  accepted('dashes', ' 55-1234-5678 '),
  accepted('dots', '55.1234.5678'),
  accepted('parentheses', '(55) 1234-5678'),
  accepted('slashes', '55/1234/5678'),
  accepted('a non-breaking hyphen', '55\u20111234\u20115678'),
  accepted('an en dash', '55\u20131234\u20135678'),
  accepted('an em dash', '55\u20141234\u20145678'),
  accepted('+52', '+52 55 1234 5678'),
  accepted('+52 in parentheses', '(+52) 55 1234 5678'),
  accepted('+52 1', '+52 1 55 1234 5678'),
  accepted('+52 1 in parentheses', '(+52 1) 55 1234 5678'),
  accepted('52 without +', '52 55 1234 5678'),
  accepted('521', '5215512345678'),
  accepted('044', '044 55 1234 5678'),
  accepted('045', '045 55 1234 5678'),
  accepted('045 in parentheses', '(045) 55-1234-5678'),
  // Contacts on iOS wrap a copied number in direction marks and may use
  // non-breaking spaces and hyphens.
  accepted(
    'a number pasted from the contacts',
    '\u202A+52\u00A055\u00A01234\u20115678\u202C',
  ),
  accepted(
    'direction marks around an old prefix',
    '\u2068044 55 1234 5678\u2069',
  ),
  accepted('another country with +', '+1 415 555 2671', '+14155552671'),

  refused('an empty text', ''),
  refused('only spaces', '   '),
  refused('only direction marks', '\u202A\u202C'),
  refused('a word', 'hola'),
  refused('a letter after the digits', '+525500000001x'),
  refused('an extension after the digits', '55 0000 0001 ext 3'),
  refused('a word before the digits', 'cel 55 0000 0001'),
  refused('letters in place of digits', '55 0000 OOO1'),
  refused('a letter as the last digit', '55 1234 567a'),
  refused('a symbol', '55 0000 0001 #3'),
  refused('two plus signs', '++525512345678'),
  refused('a plus sign between the digits', '55+1234 5678'),
  refused('9 digits', '551234567'),
  refused('12 digits', '551234567890'),
  refused('+52 and 9 digits', '+52 55 1234 567'),
  refused('+52 and 11 digits', '+52 55 1234 56789'),
  refused('+52 1 and 11 digits', '+52 1 55 1234 56789'),
  refused('044 and 9 digits', '044 55 1234 567'),
  refused('045 and 11 digits', '045 55 1234 56789'),
  refused('a country code that starts with 0', '+0 415 555 2671'),
  refused('+ and 7 digits', '+1234567'),
  refused('+ and 16 digits', '+1234567890123456'),
];

/**
 * A number from the United States with one digit missing. The two apps rightly
 * differ here: the mobile app knows the length of each country and refuses it,
 * and the panel has no country table and accepts any E.164 length.
 */
export const SHORT_NUMBER_FROM_ANOTHER_COUNTRY = '+1 415 555 267';
