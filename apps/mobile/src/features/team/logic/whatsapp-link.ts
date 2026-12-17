import { parsePhone } from '@/shared/phone';

/**
 * A wa.me link that opens a chat with `phoneE164` and `text` ready to send.
 * WhatsApp wants the number with its country code and without the plus. The
 * app itself sends nothing to the invited person (L27). Null for a number that
 * is not E.164.
 */
export const whatsappUrl = (phoneE164: string, text: string): string | null => {
  const phone = parsePhone(phoneE164);
  if (!phone.ok || phone.e164 !== phoneE164) {
    return null;
  }
  return `https://wa.me/${phoneE164.slice(1)}?text=${encodeURIComponent(text)}`;
};
