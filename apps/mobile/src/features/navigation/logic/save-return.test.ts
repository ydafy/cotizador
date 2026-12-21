import { describe, expect, test } from 'bun:test';

import { returnAfterSave } from './save-return';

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
