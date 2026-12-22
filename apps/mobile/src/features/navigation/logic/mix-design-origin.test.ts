import { describe, expect, test } from 'bun:test';

import { mixDesignBackTarget, originParams } from './mix-design-origin';

const NOT_THE_HOME = [undefined, '', 'Home', 'catalog', '/', ['home']];

describe('mixDesignBackTarget (S5, S6: where Back leads from a mix design)', () => {
  test('opened from the home, it goes back to the home', () => {
    expect(mixDesignBackTarget({ origin: 'home', inCatalog: false })).toBe('/');
  });

  test('opened from the list of Inicio, or with any other origin, it goes back to that list', () => {
    for (const origin of NOT_THE_HOME) {
      expect(mixDesignBackTarget({ origin, inCatalog: false })).toBe(
        '/mix-designs',
      );
    }
  });

  test('in the Catálogo tab it stays in that tab, whatever the origin says', () => {
    for (const origin of ['home', ...NOT_THE_HOME]) {
      expect(mixDesignBackTarget({ origin, inCatalog: true })).toBe('/catalog');
    }
  });
});

describe('originParams (S5: a copy keeps where the original was opened from)', () => {
  test('the home goes along', () => {
    expect(originParams('home')).toEqual({ origin: 'home' });
  });

  test('anything else a link carries is dropped', () => {
    for (const origin of NOT_THE_HOME) {
      expect(originParams(origin)).toEqual({});
    }
  });
});
