import { describe, expect, test } from 'bun:test';

import { initials } from './initials';

describe('initials (S2: the profile card and the header button)', () => {
  test('two words: the first letter of each', () => {
    expect(initials('Javier Ramírez')).toBe('JR');
  });

  test('more than two words: the first two, a given name and the first surname', () => {
    expect(initials('Javier Ramírez López')).toBe('JR');
  });

  test('one word: its first letter only', () => {
    expect(initials('Javier')).toBe('J');
  });

  test('lowercase letters are capitalized', () => {
    expect(initials('ana lópez')).toBe('AL');
  });

  test('an accented initial keeps its accent', () => {
    expect(initials('Ángel Úrsulo')).toBe('ÁÚ');
  });

  test('a decomposed accent stays with its letter', () => {
    // "A" and "E" each followed by a combining acute accent (U+0301).
    expect(initials('Ángel Édgar')).toBe('ÁÉ');
  });

  test('extra spaces, tabs and line breaks are ignored', () => {
    expect(initials('  Javier \t  Ramírez \n')).toBe('JR');
  });

  test('an empty or blank name has no initials', () => {
    expect(initials('')).toBe('');
    expect(initials('   ')).toBe('');
  });
});
