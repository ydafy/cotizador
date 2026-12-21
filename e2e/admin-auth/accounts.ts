/**
 * The accounts of the admin sign-in e2e (playwright.auth.config.ts). The
 * invited numbers are test numbers of supabase/config.jsonc (auth.sms.test_otp)
 * with their fixed codes; the uninvited one is outside that list, and the
 * Before User Created hook refuses it before any code is sent. They share the
 * numbers of scripts/dev/mobile-e2e.ts and scripts/verify/phone-sign-in.harness.ts,
 * so the seed refuses to start while another run holds one of them.
 */
export const COMPANY = 'Panel e2e (admin sign-in)';

export interface Account {
  /** As a person types it in the phone field. */
  typed: string;
  e164: string;
  /** As the code screen shows it. */
  masked: string;
  code: string;
  name: string;
  role: 'owner' | 'seller';
}

export const OWNER: Account = {
  typed: '55 0000 0002',
  e164: '+525500000002',
  masked: '+52 55 •••• 0002',
  code: '222222',
  name: 'Olga Panel',
  role: 'owner',
};

export const SELLER: Account = {
  typed: '55 0000 0001',
  e164: '+525500000001',
  masked: '+52 55 •••• 0001',
  code: '111111',
  name: 'Sergio Panel',
  role: 'seller',
};

/** Signs in only as far as a wrong code: Auth sends its code, the test types another. */
export const WRONG_CODE: Account = {
  typed: '55 0000 0003',
  e164: '+525500000003',
  masked: '+52 55 •••• 0003',
  code: '333333',
  name: 'Rosa Panel',
  role: 'seller',
};

export const UNINVITED = { typed: '55 0000 0099', e164: '+525500000099' };

export const INVITED = [OWNER, SELLER, WRONG_CODE] as const;

/** Every number the run signs in with or is refused for. */
export const PHONES = [...INVITED.map(({ e164 }) => e164), UNINVITED.e164];
