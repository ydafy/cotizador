import { describe, expect, test } from 'bun:test';

import { sampleMixDesignCatalog } from './sample-mix-design-catalog';

describe('sampleMixDesignCatalog', () => {
  test('lists the five sample designs of the artboard, each with its own id', async () => {
    const designs = await sampleMixDesignCatalog.listMixDesigns();
    expect(designs.map((design) => design.name)).toEqual([
      "f'c 150",
      "f'c 200",
      "f'c 250",
      "f'c 250 bombeable",
      "f'c 300",
    ]);
    expect(new Set(designs.map((design) => design.id)).size).toBe(5);
  });
});
