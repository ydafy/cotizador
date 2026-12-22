import { describe, expect, test } from 'bun:test';

import {
  isFirstTab,
  isFormRoute,
  showsTabBar,
  startScreenFor,
  tabsFor,
} from './tab-rules';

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
  test('an owner sees no tab bar in any tab while setting up', () => {
    expect(showsTabBar('owner', 'setup', true)).toBe(false);
    expect(showsTabBar('owner', 'setup', false)).toBe(false);
  });

  test('until the home knows, an owner sees no tab bar on the first tab, whose home is about to report', () => {
    expect(showsTabBar('owner', 'checking', true)).toBe(false);
  });

  test('until the home knows, an owner sees the tab bar in any other tab, so a cold start there is not stuck', () => {
    expect(showsTabBar('owner', 'checking', false)).toBe(true);
  });

  test('an owner sees the tab bar once the plant is set up', () => {
    expect(showsTabBar('owner', 'ready', true)).toBe(true);
    expect(showsTabBar('owner', 'ready', false)).toBe(true);
  });

  test('a failed first read shows the tab bar, so the owner is not stuck', () => {
    expect(showsTabBar('owner', 'failed', true)).toBe(true);
    expect(showsTabBar('owner', 'failed', false)).toBe(true);
  });

  test('a seller always sees the tab bar: setup mode is never theirs', () => {
    for (const mode of ['checking', 'setup', 'ready', 'failed'] as const) {
      expect(showsTabBar('seller', mode, true)).toBe(true);
      expect(showsTabBar('seller', mode, false)).toBe(true);
    }
  });
});

describe('isFirstTab (S4: the tab whose home reports the setup)', () => {
  test('any screen of the (home) stack is in the first tab', () => {
    expect(isFirstTab(['(tabs)', '(home)'])).toBe(true);
    expect(isFirstTab(['(tabs)', '(home)', 'mix-designs', '[id]'])).toBe(true);
  });

  test('before the tabs name one, they are opening on the first', () => {
    expect(isFirstTab(['(tabs)'])).toBe(true);
    expect(isFirstTab([])).toBe(true);
  });

  test('Catálogo, Equipo and Perfil are not the first tab', () => {
    expect(isFirstTab(['(tabs)', '(catalog)', 'catalog'])).toBe(false);
    expect(isFirstTab(['(tabs)', '(catalog)', 'mix-designs', '[id]'])).toBe(
      false,
    );
    expect(isFirstTab(['(tabs)', '(team)', 'team'])).toBe(false);
    expect(isFirstTab(['(tabs)', '(account)', 'account'])).toBe(false);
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
