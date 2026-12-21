import { describe, expect, test } from 'bun:test';

import {
  isAfterNewMaterial,
  priceFormAfterNewMaterial,
  returnAfterPrice,
  returnAfterSave,
} from './save-return';

describe('returnAfterSave (S9: back to where the owner started)', () => {
  test('a new material or mix design goes back to the list it was opened from', () => {
    for (const kind of ['material', 'mixDesign'] as const) {
      expect(
        returnAfterSave({
          kind,
          flow: undefined,
          canGoBack: true,
          inCatalog: true,
        }),
      ).toEqual({ to: 'back' });
      expect(
        returnAfterSave({
          kind,
          flow: undefined,
          canGoBack: true,
          inCatalog: false,
        }),
      ).toEqual({ to: 'back' });
    }
  });

  test('opened from the setup wizard, it goes back to the wizard', () => {
    expect(
      returnAfterSave({
        kind: 'material',
        flow: 'setup',
        canGoBack: true,
        inCatalog: false,
      }),
    ).toEqual({ to: 'back' });
  });

  test('with nothing to go back to, it opens the list of its stack', () => {
    expect(
      returnAfterSave({
        kind: 'material',
        flow: undefined,
        canGoBack: false,
        inCatalog: true,
      }),
    ).toEqual({ to: 'list', href: '/catalog' });
    expect(
      returnAfterSave({
        kind: 'mixDesign',
        flow: undefined,
        canGoBack: false,
        inCatalog: true,
      }),
    ).toEqual({ to: 'list', href: '/catalog' });
    expect(
      returnAfterSave({
        kind: 'material',
        flow: undefined,
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/materials' });
    expect(
      returnAfterSave({
        kind: 'mixDesign',
        flow: undefined,
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/mix-designs' });
  });

  test('from the setup wizard with nothing to go back to, it opens the wizard', () => {
    expect(
      returnAfterSave({
        kind: 'mixDesign',
        flow: 'setup',
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/setup' });
  });

  test('a flow other than setup is the ordinary flow', () => {
    expect(
      returnAfterSave({
        kind: 'material',
        flow: ['setup'],
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/materials' });
  });
});

describe('priceFormAfterNewMaterial (S15: a new material opens its price form)', () => {
  test('outside the wizard, the price form of the new material, marked as just created', () => {
    expect(
      priceFormAfterNewMaterial({ materialId: 'm-1', flow: undefined }),
    ).toEqual({
      pathname: '/materials/[id]/price',
      params: { id: 'm-1', after: 'new-material' },
    });
  });

  test('from the setup wizard, it keeps the wizard flow', () => {
    expect(
      priceFormAfterNewMaterial({ materialId: 'm-1', flow: 'setup' }),
    ).toEqual({
      pathname: '/materials/[id]/price',
      params: { id: 'm-1', after: 'new-material', flow: 'setup' },
    });
  });

  test('a flow other than setup is dropped', () => {
    expect(
      priceFormAfterNewMaterial({ materialId: 'm-1', flow: ['setup'] }),
    ).toEqual({
      pathname: '/materials/[id]/price',
      params: { id: 'm-1', after: 'new-material' },
    });
  });
});

describe('isAfterNewMaterial (S15: the price form offers "Ahora no")', () => {
  test('only the new material mark counts', () => {
    expect(isAfterNewMaterial('new-material')).toBe(true);
    expect(isAfterNewMaterial(undefined)).toBe(false);
    expect(isAfterNewMaterial(['new-material'])).toBe(false);
    expect(isAfterNewMaterial('other')).toBe(false);
  });
});

describe('returnAfterPrice (S15: "Ahora no" and a saved price return to where the material was started)', () => {
  test('right after a new material, it goes back to the list or wizard the material was started from', () => {
    for (const inCatalog of [true, false]) {
      for (const flow of [undefined, 'setup']) {
        expect(
          returnAfterPrice({
            after: 'new-material',
            flow,
            canGoBack: true,
            inCatalog,
          }),
        ).toEqual({ to: 'back' });
      }
    }
  });

  test('right after a new material with nothing to go back to, it opens the list of its stack or the wizard', () => {
    expect(
      returnAfterPrice({
        after: 'new-material',
        flow: undefined,
        canGoBack: false,
        inCatalog: true,
      }),
    ).toEqual({ to: 'list', href: '/catalog' });
    expect(
      returnAfterPrice({
        after: 'new-material',
        flow: undefined,
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/materials' });
    expect(
      returnAfterPrice({
        after: 'new-material',
        flow: 'setup',
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/setup' });
  });

  test('a price form opened from a material, a mix design or the wizard step 2 goes back where it was opened', () => {
    expect(
      returnAfterPrice({
        after: undefined,
        flow: undefined,
        canGoBack: true,
        inCatalog: true,
      }),
    ).toEqual({ to: 'back' });
    expect(
      returnAfterPrice({
        after: undefined,
        flow: undefined,
        canGoBack: true,
        inCatalog: false,
      }),
    ).toEqual({ to: 'back' });
  });

  test('a price form opened by a link, with nothing to go back to, opens the materials of its stack', () => {
    expect(
      returnAfterPrice({
        after: undefined,
        flow: undefined,
        canGoBack: false,
        inCatalog: true,
      }),
    ).toEqual({ to: 'list', href: '/catalog' });
    expect(
      returnAfterPrice({
        after: undefined,
        flow: undefined,
        canGoBack: false,
        inCatalog: false,
      }),
    ).toEqual({ to: 'list', href: '/materials' });
  });
});
