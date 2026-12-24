import { describe, expect, test } from 'bun:test';

import { codeForm, pastedCode, phoneForm } from './sign-in-forms';

const issues = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) =>
  result.success
    ? []
    : (result.error?.issues ?? []).map(({ path, message }) => ({
        path,
        message,
      }));

describe('phoneForm', () => {
  test('turns a typed number into E.164', () => {
    expect(phoneForm.parse({ phone: '55 1234 4821' })).toEqual({
      phone: '+525512344821',
    });
  });

  test('turns a number saved with an old Mexican prefix into E.164', () => {
    expect(phoneForm.parse({ phone: '044 55 1234 4821' })).toEqual({
      phone: '+525512344821',
    });
  });

  test('refuses a number that is not 10 digits with the es-MX key of the message', () => {
    for (const phone of ['', '55 1234', 'hola']) {
      expect(issues(phoneForm.safeParse({ phone }))).toEqual([
        { path: ['phone'], message: 'auth.phone.invalid' },
      ]);
    }
  });
});

describe('codeForm', () => {
  test('reads 6 digits, with or without spaces', () => {
    expect(codeForm.parse({ code: '482170' })).toEqual({ code: '482170' });
    expect(codeForm.parse({ code: '482 170' })).toEqual({ code: '482170' });
  });

  test('refuses anything but 6 digits with the es-MX key of the message', () => {
    for (const code of ['', '4821', '4821700', 'abcdef']) {
      expect(issues(codeForm.safeParse({ code }))).toEqual([
        { path: ['code'], message: 'auth.code.invalid' },
      ]);
    }
  });
});

describe('pastedCode', () => {
  test('keeps only the digits of a pasted code', () => {
    expect(pastedCode('12 34-56')).toBe('123456');
  });

  test('keeps at most 6 digits', () => {
    expect(pastedCode('1234567890')).toBe('123456');
  });

  test('is null when the text has no digit, so the paste goes through', () => {
    expect(pastedCode('hola')).toBeNull();
  });
});
