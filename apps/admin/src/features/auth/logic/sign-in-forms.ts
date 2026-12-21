import { parseCode } from '@cotizador/auth/otp-code';
import { z } from 'zod';

import { parsePhone } from './phone';

/** The length of the code Auth sends. */
export const CODE_LENGTH = 6;

/**
 * The two sign-in forms, for React Hook Form (ADR 0008). Each message is the
 * es-MX key the screen translates. Parsing gives the value the Auth call takes.
 */
export const phoneForm = z.object({
  phone: z.string().transform((value, context) => {
    const phone = parsePhone(value);
    if (!phone.ok) {
      context.addIssue({ code: 'custom', message: 'auth.phone.invalid' });
      return z.NEVER;
    }
    return phone.e164;
  }),
});

export const codeForm = z.object({
  code: z.string().transform((value, context) => {
    const code = parseCode(value);
    if (code === null) {
      context.addIssue({ code: 'custom', message: 'auth.code.invalid' });
      return z.NEVER;
    }
    return code;
  }),
});

/**
 * The code in pasted text, which may come with spaces or a dash: its digits,
 * at most 6. Null when it has no digit, so the paste goes through as typed.
 */
export const pastedCode = (text: string): string | null => {
  const digits = text.replace(/\D/g, '');
  return digits === '' ? null : digits.slice(0, CODE_LENGTH);
};

export type PhoneFormInput = z.input<typeof phoneForm>;
export type CodeFormInput = z.input<typeof codeForm>;
