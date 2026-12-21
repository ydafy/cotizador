import { describe, expect, test } from 'bun:test';

import { isFormRoute, showsTabBar, startScreenFor, tabsFor } from './tab-rules';

describe('tabsFor (S6, L7: the tabs each role sees)', () => {
  test('an owner sees Inicio, Catálogo, Equipo and Perfil, in that order', () => {
    expect(tabsFor('owner')).toEqual(['home', 'catalog', 'team', 'account']);
  });

  test('a seller sees only Cotizar and Perfil, in that order', () => {
    expect(tabsFor('seller')).toEqual(['quote', 'account']);
  });
});

describe('startScreenFor (S6, L7: the root of the first tab)', () => {
  test('an owner starts on the home, which opens the new quote in its stack', () => {
    expect(startScreenFor('owner')).toBe('home');
  });

  test('a seller starts on the new quote, with no greeting home', () => {
    expect(startScreenFor('seller')).toBe('newQuote');
  });
});

describe('showsTabBar (S4: no tabs while the owner sets up the plant)', () => {
  test('an owner sees no tab bar while setting up or until the home knows', () => {
    expect(showsTabBar('owner', 'setup')).toBe(false);
    expect(showsTabBar('owner', 'checking')).toBe(false);
  });

  test('an owner sees the tab bar once the plant is set up', () => {
    expect(showsTabBar('owner', 'ready')).toBe(true);
  });

  test('a failed first read shows the tab bar, so the owner is not stuck', () => {
    expect(showsTabBar('owner', 'failed')).toBe(true);
  });

  test('a seller always sees the tab bar: setup mode is never theirs', () => {
    expect(showsTabBar('seller', 'checking')).toBe(true);
    expect(showsTabBar('seller', 'setup')).toBe(true);
  });
});

describe('isFormRoute (S11: forms hide the tab bar)', () => {
  test('the new and edit forms of materials, prices and mix designs are forms', () => {
    for (const segments of [
      ['(tabs)', '(catalog)', 'materials', 'new'],
      ['(tabs)', '(home)', 'materials', 'new'],
      ['(tabs)', '(catalog)', 'materials', '[id]', 'price'],
      ['(tabs)', '(home)', 'materials', '[id]', 'price'],
      ['(tabs)', '(catalog)', 'mix-designs', 'new'],
      ['(tabs)', '(home)', 'mix-designs', 'new'],
      ['(tabs)', '(catalog)', 'mix-designs', '[id]', 'edit'],
    ]) {
      expect(isFormRoute(segments)).toBe(true);
    }
  });

  test('lists, details, the home and the other tabs are not forms', () => {
    for (const segments of [
      ['(tabs)', '(home)'],
      ['(tabs)', '(home)', 'setup'],
      ['(tabs)', '(home)', 'quote', 'new'],
      ['(tabs)', '(catalog)', 'catalog'],
      ['(tabs)', '(home)', 'materials'],
      ['(tabs)', '(catalog)', 'materials', '[id]'],
      ['(tabs)', '(catalog)', 'mix-designs', '[id]'],
      ['(tabs)', '(team)', 'team'],
      ['(tabs)', '(account)', 'account'],
      [],
    ]) {
      expect(isFormRoute(segments)).toBe(false);
    }
  });
});
