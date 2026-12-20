import { describe, expect, test } from 'bun:test';

import { sortedCopy } from './sorted-copy';

describe('sortedCopy', () => {
  test('returns the items sorted and leaves the original as it was', () => {
    const items = ['grava', 'agua', 'cemento'];
    expect(sortedCopy(items, (a, b) => a.localeCompare(b))).toEqual([
      'agua',
      'cemento',
      'grava',
    ]);
    expect(items).toEqual(['grava', 'agua', 'cemento']);
  });
});
