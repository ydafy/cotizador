import { describe, expect, test } from 'bun:test';

import type { MixDesignErrorKey } from '@cotizador/costs/mix-design-error';

import { archiveNews } from './mix-design-news';

describe('what the detail says after an archive or a restore', () => {
  test.each([
    [true, 'archived'],
    [false, 'restored'],
  ] as const)('saved with archived %p: %s', (archive, kind) => {
    expect(archiveNews({ archive, error: null }, archive)).toEqual({ kind });
  });

  test('nothing once the mix design changed again somewhere else', () => {
    expect(archiveNews({ archive: true, error: null }, false)).toBeNull();
  });

  test.each<[MixDesignErrorKey | 'unconfirmed']>([
    ['notAllowed'],
    ['network'],
    ['timeout'],
    ['unclear'],
    ['unconfirmed'],
    ['unknown'],
  ])('%s while it is in the old state is a failure', (error) => {
    expect(archiveNews({ archive: true, error }, false)).toEqual({
      kind: 'failed',
      error,
    });
  });

  // The request arrived after all, and a later read shows it.
  test.each(['network', 'timeout', 'unclear', 'unconfirmed'] as const)(
    '%s with the wanted state in a later read is saved',
    (error) => {
      expect(archiveNews({ archive: false, error }, false)).toEqual({
        kind: 'restored',
      });
    },
  );

  test('a refusal is never told as saved, whoever made the change', () => {
    expect(
      archiveNews({ archive: true, error: 'notAllowed' }, true),
    ).toBeNull();
  });
});
