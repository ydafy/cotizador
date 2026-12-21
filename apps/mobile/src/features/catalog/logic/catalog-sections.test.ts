import { describe, expect, test } from 'bun:test';

import { CATALOG_SECTIONS, INITIAL_CATALOG_SECTION } from './catalog-sections';

describe('Catálogo sections (S7)', () => {
  test('the selector reads "Mezclas | Insumos" and opens on Mezclas', () => {
    expect(CATALOG_SECTIONS).toEqual(['mixDesigns', 'materials']);
    expect(INITIAL_CATALOG_SECTION).toBe('mixDesigns');
  });
});
