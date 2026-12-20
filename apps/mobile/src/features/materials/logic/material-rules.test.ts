import { describe, expect, test } from 'bun:test';

import { canManageMaterials } from './material-rules';

describe('canManageMaterials', () => {
  test('only an owner reaches the materials (S2)', () => {
    expect(canManageMaterials('owner')).toBe(true);
    expect(canManageMaterials('seller')).toBe(false);
  });
});
