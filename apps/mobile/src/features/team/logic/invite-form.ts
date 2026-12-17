import { z } from 'zod';

import { parsePhone } from '@/shared/phone';

/** The longest name an owner gives an invited seller, after trimming. */
export const DISPLAY_NAME_MAX = 80;

const fieldErrors = ['nameRequired', 'nameTooLong', 'phoneInvalid'] as const;

/** A field's message: a key under team.invite.errors in es-MX. */
export type InviteFieldError = (typeof fieldErrors)[number] | 'unknownField';

/**
 * The invite form (L27): a display name and a phone, +52 when typed without a
 * country code. The output is what the insert sends, besides the company.
 */
export const inviteFormSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'nameRequired')
      .max(DISPLAY_NAME_MAX, 'nameTooLong'),
    phone: z.string().transform((value, context) => {
      const phone = parsePhone(value);
      if (!phone.ok) {
        context.addIssue({ code: 'custom', message: 'phoneInvalid' });
        return z.NEVER;
      }
      return phone.e164;
    }),
  })
  .transform(({ displayName, phone }) => ({ displayName, phoneE164: phone }));

/** What the fields hold while the owner types. */
export type InviteFormInput = z.input<typeof inviteFormSchema>;
/** What a valid form gives. */
export type InviteFormValues = z.output<typeof inviteFormSchema>;

const fieldError = z.enum(fieldErrors);

/** The copy key for a field's message, or null when the field is valid. */
export const inviteFieldError = (
  message: string | undefined,
): InviteFieldError | null => {
  if (message === undefined) {
    return null;
  }
  const parsed = fieldError.safeParse(message);
  return parsed.success ? parsed.data : 'unknownField';
};
