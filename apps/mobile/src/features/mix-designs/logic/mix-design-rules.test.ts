import { describe, expect, test } from 'bun:test';

import { canManageMixDesigns, parseMixDesignId } from './mix-design-rules';

describe('canManageMixDesigns', () => {
  test('only an owner reaches the mix designs (S2)', () => {
    expect(canManageMixDesigns('owner')).toBe(true);
    expect(canManageMixDesigns('seller')).toBe(false);
  });
});

describe('parseMixDesignId', () => {
  test('a link opens a mix design only with a uuid', () => {
    const id = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
    expect(parseMixDesignId(id)).toBe(id);
    expect(parseMixDesignId('new')).toBeNull();
    expect(parseMixDesignId([id, id])).toBeNull();
    expect(parseMixDesignId(undefined)).toBeNull();
  });
});
