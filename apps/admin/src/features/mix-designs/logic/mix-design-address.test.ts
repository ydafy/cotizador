import { describe, expect, test } from 'bun:test';

import {
  mixDesignIdFromParam,
  mixDesignSearch,
  mixDesignsSearch,
  mixFilterFromSearch,
  mixPageKey,
  newMixDesignSearch,
  sameEditor,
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

const at = (pathname: string, search: object = {}) => ({ pathname, search });

describe('the address of the editor', () => {
  const OTHER = '00000000-0000-4000-8000-f00000000002';

  test('?copia= is the mix design that a new one copies, with its price form', () => {
    expect(newMixDesignSearch({ copia: ID, precio: OTHER, ver: 'x' })).toEqual({
      copia: ID,
      precio: OTHER,
    });
    expect(newMixDesignSearch({ copia: ID.toUpperCase() })).toEqual({
      copia: ID,
    });
  });

  test.each<[unknown]>([[undefined], [''], ['12'], [12], [null], [[ID]]])(
    'it is an empty one with %p',
    (copia) => {
      expect(newMixDesignSearch({ copia })).toEqual({});
    },
  );

  const NEW = '/mezclas/nueva';

  test('the price form opens and closes over the same editor', () => {
    expect(sameEditor(at(NEW), at(NEW, { precio: ID }))).toBe(true);
    expect(
      sameEditor(at(NEW, { copia: ID, precio: OTHER }), at(NEW, { copia: ID })),
    ).toBe(true);
    // As the browser may give it back.
    expect(sameEditor(at(NEW), at(`${NEW}/`))).toBe(true);
  });

  test('another page, or a copy of another one, is another form', () => {
    expect(sameEditor(at(NEW), at('/mezclas'))).toBe(false);
    expect(sameEditor(at(`/mezclas/${ID}/editar`), at(`/mezclas/${ID}`))).toBe(
      false,
    );
    expect(
      sameEditor(at(`/mezclas/${ID}/editar`), at(`/mezclas/${OTHER}/editar`)),
    ).toBe(false);
    expect(sameEditor(at(NEW), at(NEW, { copia: ID }))).toBe(false);
    expect(sameEditor(at(NEW, { copia: ID }), at(NEW, { copia: OTHER }))).toBe(
      false,
    );
  });

  test('a page keeps its key while its price form opens', () => {
    const pages = [
      null,
      { kind: 'detail', id: ID, priceOf: null },
      { kind: 'edit', id: ID, priceOf: null },
      { kind: 'edit', id: null, priceOf: null },
      { kind: 'new', copyOf: null, priceOf: null },
      { kind: 'new', copyOf: ID, priceOf: null },
    ] as const;
    expect(new Set(pages.map(mixPageKey)).size).toBe(pages.length);
    expect(mixPageKey({ kind: 'edit', id: ID, priceOf: OTHER })).toBe(
      mixPageKey({ kind: 'edit', id: ID, priceOf: null }),
    );
  });
});
