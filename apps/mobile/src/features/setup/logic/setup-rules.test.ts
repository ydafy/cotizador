import { describe, expect, test } from 'bun:test';

import { canSetUpPlant } from './setup-rules';

describe('canSetUpPlant', () => {
  test('only an owner reaches the setup and its summary (S2)', () => {
    expect(canSetUpPlant('owner')).toBe(true);
    expect(canSetUpPlant('seller')).toBe(false);
  });
});
