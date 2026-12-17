import { describe, expect, test } from 'bun:test';

import {
  DISPLAY_NAME_MAX,
  inviteFieldError,
  inviteFormSchema,
} from './invite-form';

const issues = (input: unknown) => {
  const result = inviteFormSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

describe('inviteFormSchema', () => {
  test('trims the name and reads a 10-digit number as +52', () => {
    expect(
      inviteFormSchema.parse({
        displayName: '  Ana Pérez  ',
        phone: '55 1234 5678',
      }),
    ).toEqual({ displayName: 'Ana Pérez', phoneE164: '+525512345678' });
  });

  test('keeps a number typed with its country code', () => {
    expect(
      inviteFormSchema.parse({ displayName: 'Bob', phone: '+1 415 555 2671' }),
    ).toEqual({ displayName: 'Bob', phoneE164: '+14155552671' });
  });

  test('refuses an empty or blank name', () => {
    for (const displayName of ['', '   ']) {
      expect(issues({ displayName, phone: '5512345678' })).toEqual([
        ['displayName', 'nameRequired'],
      ]);
    }
  });

  test(`accepts a name of ${DISPLAY_NAME_MAX} characters and refuses one more`, () => {
    expect(DISPLAY_NAME_MAX).toBe(80);
    expect(
      issues({ displayName: 'a'.repeat(80), phone: '5512345678' }),
    ).toEqual([]);
    // Spaces around the name do not count.
    expect(
      issues({ displayName: ` ${'a'.repeat(80)} `, phone: '5512345678' }),
    ).toEqual([]);
    expect(
      issues({ displayName: 'a'.repeat(81), phone: '5512345678' }),
    ).toEqual([['displayName', 'nameTooLong']]);
  });

  test('refuses a phone that is not a possible number', () => {
    for (const phone of ['', '551234567', '551234567890', 'hola']) {
      expect(issues({ displayName: 'Ana', phone })).toEqual([
        ['phone', 'phoneInvalid'],
      ]);
    }
  });

  test('reports both fields at once', () => {
    expect(issues({ displayName: '', phone: 'x' })).toEqual([
      ['displayName', 'nameRequired'],
      ['phone', 'phoneInvalid'],
    ]);
  });
});

describe('inviteFieldError', () => {
  test('reads the schema messages and nothing else', () => {
    expect(inviteFieldError('nameRequired')).toBe('nameRequired');
    expect(inviteFieldError('nameTooLong')).toBe('nameTooLong');
    expect(inviteFieldError('phoneInvalid')).toBe('phoneInvalid');
    expect(inviteFieldError(undefined)).toBeNull();
    expect(inviteFieldError('Required')).toBe('unknownField');
  });
});
