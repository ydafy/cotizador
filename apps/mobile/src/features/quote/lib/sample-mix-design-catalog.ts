import type { MixDesign } from '../logic/mix-design';

import type { MixDesignCatalog } from './mix-design-catalog';

/**
 * SAMPLE DATA, not a company's mix designs. The five designs of artboard 03,
 * so the quote can be built before #17 merges (S1.4). T4 deletes this file and
 * passes a catalog that reads the real mix designs.
 *
 * TMA 3/4" is written as 19 mm and 3/8" as 9.5 mm, the unit #17 stores.
 */
const SAMPLE_MIX_DESIGNS: readonly MixDesign[] = [
  {
    id: 'sample-fc-150',
    name: "f'c 150",
    strengthKgCm2: '150',
    slumpCm: '10',
    maxAggregateSizeMm: '19',
  },
  {
    id: 'sample-fc-200',
    name: "f'c 200",
    strengthKgCm2: '200',
    slumpCm: '10',
    maxAggregateSizeMm: '19',
  },
  {
    id: 'sample-fc-250',
    name: "f'c 250",
    strengthKgCm2: '250',
    slumpCm: '14',
    maxAggregateSizeMm: '19',
  },
  {
    id: 'sample-fc-250-pumpable',
    name: "f'c 250 bombeable",
    strengthKgCm2: '250',
    slumpCm: '18',
    maxAggregateSizeMm: '9.5',
  },
  {
    id: 'sample-fc-300',
    name: "f'c 300",
    strengthKgCm2: '300',
    slumpCm: '14',
    maxAggregateSizeMm: '19',
  },
];

export const sampleMixDesignCatalog: MixDesignCatalog = {
  listMixDesigns: () => Promise.resolve([...SAMPLE_MIX_DESIGNS]),
};
