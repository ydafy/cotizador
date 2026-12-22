import { describe, expect, test } from 'bun:test';

import {
  mixDesignIdFromParam,
  mixDesignSearch,
  mixDesignsSearch,
  mixFilterFromSearch,
  searchForMixFilter,
  shownMixFilter,
} from './mix-design-address';

const ID = '00000000-0000-4000-8000-f00000000001';

describe('the filter of /mezclas', () => {
  test('Archivadas is ?ver=archivadas, both ways, and Activas has no param', () => {
    expect(searchForMixFilter('archived')).toEqual({ ver: 'archivadas' });
    expect(mixDesignsSearch({ ver: 'archivadas' })).toEqual({
      ver: 'archivadas',
    });
    expect(mixFilterFromSearch({ ver: 'archivadas' })).toBe('archived');
    expect(searchForMixFilter('active')).toEqual({});
    expect(mixFilterFromSearch({})).toBe('active');
  });

  test.each<[unknown]>([
    ['archived'],
    ['activas'],
    [''],
    [1],
    [null],
    [['archivadas']],
  ])('an unknown value is Activas: %p', (ver) => {
    expect(mixDesignsSearch({ ver })).toEqual({});
    expect(mixFilterFromSearch({ ver })).toBe('active');
  });

  test('drops the params the page does not have', () => {
    expect(mixDesignsSearch({ ver: 'archivadas', precio: ID })).toEqual({
      ver: 'archivadas',
    });
  });

  test('Archivadas shows only while there is an archived one', () => {
    expect(shownMixFilter('archived', 2)).toBe('archived');
    expect(shownMixFilter('archived', 0)).toBe('active');
    expect(shownMixFilter('active', 2)).toBe('active');
  });
});

describe('the address of a mix design', () => {
  test('its id is a uuid, as the database writes it', () => {
    expect(mixDesignIdFromParam(ID)).toBe(ID);
    expect(mixDesignIdFromParam(ID.toUpperCase())).toBe(ID);
  });

  test.each(['12', 'nueva', `${ID}0`, ' ', "' or 1=1"])(
    'anything else is no id: %p',
    (id) => {
      expect(mixDesignIdFromParam(id)).toBeNull();
    },
  );

  test('?precio= is the material whose new price is open', () => {
    expect(mixDesignSearch({ precio: ID })).toEqual({ precio: ID });
  });

  test.each<[unknown]>([[undefined], [''], ['12'], [12], [null], [[ID]]])(
    'no form is open with %p',
    (precio) => {
      expect(mixDesignSearch({ precio })).toEqual({});
    },
  );
});
