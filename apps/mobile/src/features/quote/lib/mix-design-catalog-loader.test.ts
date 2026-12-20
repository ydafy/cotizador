import { describe, expect, test } from 'bun:test';

import type { MixDesign } from '../logic/mix-design';

import type { MixDesignCatalog } from './mix-design-catalog';
import {
  createMixDesignCatalogLoader,
  type MixDesignCatalogState,
} from './mix-design-catalog-loader';

// An example design for the tests, not real company data.
const design = (id: string): MixDesign => ({
  id,
  name: `f'c ${id}`,
  strengthKgCm2: '250',
  slumpCm: '14',
  maxAggregateSizeMm: '19',
});

// A catalog whose reads the test settles one by one.
const controlledCatalog = () => {
  const reads: {
    resolve: (designs: MixDesign[]) => void;
    reject: (error: unknown) => void;
  }[] = [];
  const catalog: MixDesignCatalog = {
    listMixDesigns: () =>
      new Promise<MixDesign[]>((resolve, reject) => {
        reads.push({ resolve, reject });
      }),
  };
  return { catalog, reads };
};

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const read = (
  reads: ReturnType<typeof controlledCatalog>['reads'],
  n: number,
) => {
  const entry = reads[n];
  if (!entry) {
    throw new Error(`no read ${n}`);
  }
  return entry;
};

describe('createMixDesignCatalogLoader', () => {
  test('shows the designs of a read, or the failure', async () => {
    const { catalog, reads } = controlledCatalog();
    const states: MixDesignCatalogState[] = [];
    const loader = createMixDesignCatalogLoader(catalog, (state) => {
      states.push(state);
    });
    loader.read();
    read(reads, 0).resolve([design('a')]);
    await settled();
    expect(states).toEqual([{ status: 'ready', designs: [design('a')] }]);

    loader.read();
    read(reads, 1).reject(new Error('offline'));
    await settled();
    expect(states.at(-1)).toEqual({ status: 'failed' });
  });

  test('retry shows loading, then the answer of a new read', async () => {
    const { catalog, reads } = controlledCatalog();
    const states: MixDesignCatalogState[] = [];
    const loader = createMixDesignCatalogLoader(catalog, (state) => {
      states.push(state);
    });
    loader.read();
    read(reads, 0).reject(new Error('offline'));
    await settled();
    loader.retry();
    expect(states).toEqual([{ status: 'failed' }, { status: 'loading' }]);
    expect(reads).toHaveLength(2);
    read(reads, 1).resolve([design('b')]);
    await settled();
    expect(states.at(-1)).toEqual({ status: 'ready', designs: [design('b')] });
  });

  test('the newest read wins, even when an older one answers last', async () => {
    const { catalog, reads } = controlledCatalog();
    const states: MixDesignCatalogState[] = [];
    const loader = createMixDesignCatalogLoader(catalog, (state) => {
      states.push(state);
    });
    loader.read();
    loader.retry();
    read(reads, 1).resolve([design('new')]);
    await settled();
    read(reads, 0).resolve([design('old')]);
    read(reads, 0).reject(new Error('late'));
    await settled();
    expect(states).toEqual([
      { status: 'loading' },
      { status: 'ready', designs: [design('new')] },
    ]);
  });

  test('shows nothing after dispose, from a read in flight or a later retry', async () => {
    const { catalog, reads } = controlledCatalog();
    const states: MixDesignCatalogState[] = [];
    const loader = createMixDesignCatalogLoader(catalog, (state) => {
      states.push(state);
    });
    loader.read();
    loader.dispose();
    read(reads, 0).resolve([design('a')]);
    await settled();
    loader.retry();
    loader.read();
    await settled();
    expect(states).toEqual([]);
    expect(reads).toHaveLength(1);
  });
});
