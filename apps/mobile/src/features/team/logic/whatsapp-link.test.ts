import { describe, expect, test } from 'bun:test';

import { whatsappUrl } from './whatsapp-link';

describe('whatsappUrl', () => {
  test('uses the number without the plus and encodes the text', () => {
    expect(
      whatsappUrl(
        '+525512345678',
        'Hola, Ana. Concretos del Norte te invitó a Cotizador.',
      ),
    ).toBe(
      'https://wa.me/525512345678?text=Hola%2C%20Ana.%20Concretos%20del%20Norte%20te%20invit%C3%B3%20a%20Cotizador.',
    );
  });

  test('encodes characters that would break the query', () => {
    expect(whatsappUrl('+14155552671', 'a&b=c?d#e +f\nñ')).toBe(
      'https://wa.me/14155552671?text=a%26b%3Dc%3Fd%23e%20%2Bf%0A%C3%B1',
    );
  });

  test('refuses a number that is not E.164', () => {
    for (const phone of [
      '525512345678',
      '+52 55 1234 5678',
      '',
      '+0123456789',
    ]) {
      expect(whatsappUrl(phone, 'Hola')).toBeNull();
    }
  });
});
