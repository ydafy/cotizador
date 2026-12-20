import { describe, expect, test } from 'bun:test';

import { mixDesignsFromCatalogRows } from './mix-design-catalog-rows';

// Example rows for the tests, not real company data.
const COMPANY = '1d1c2b3a-4f5e-4a7b-8c6d-9e8f7a6b5c4d';
const OTHER_COMPANY = '2e2d3c4b-5a6f-4b8c-9d7e-0f1a2b3c4d5e';

const row = (id: string, companyId: string, name: string) => ({
  id,
  company_id: companyId,
  name,
  strength_kg_cm2: '250.00',
  slump_cm: '12.50',
  max_aggregate_size_mm: '19.0',
});

describe('mixDesignsFromCatalogRows', () => {
  test('maps each row to a mix design and keeps the numbers as the exact text Postgres gave', () => {
    expect(
      mixDesignsFromCatalogRows(
        [
          {
            id: 'a',
            company_id: COMPANY,
            name: "f'c 250",
            strength_kg_cm2: '250',
            slump_cm: '12.50',
            max_aggregate_size_mm: '9.5',
          },
        ],
        COMPANY,
      ),
    ).toEqual([
      {
        id: 'a',
        name: "f'c 250",
        strengthKgCm2: '250',
        slumpCm: '12.50',
        maxAggregateSizeMm: '9.5',
      },
    ]);
  });

  test('keeps only the rows of the member’s company, in the order the server sent', () => {
    const designs = mixDesignsFromCatalogRows(
      [
        row('a', COMPANY, "f'c 150"),
        row('b', OTHER_COMPANY, "f'c 200"),
        row('c', COMPANY, "f'c 300"),
      ],
      COMPANY,
    );
    expect(designs?.map((design) => design.id)).toEqual(['a', 'c']);
  });

  test('an empty catalog gives no designs', () => {
    expect(mixDesignsFromCatalogRows([], COMPANY)).toEqual([]);
    expect(
      mixDesignsFromCatalogRows([row('b', OTHER_COMPANY, 'x')], COMPANY),
    ).toEqual([]);
  });

  test('gives null for a response that is not a list of catalog rows', () => {
    expect(mixDesignsFromCatalogRows(null, COMPANY)).toBeNull();
    expect(mixDesignsFromCatalogRows({}, COMPANY)).toBeNull();
    const { slump_cm: _slump, ...withoutSlump } = row('a', COMPANY, 'x');
    expect(mixDesignsFromCatalogRows([withoutSlump], COMPANY)).toBeNull();
  });

  test('gives null when a number is not exact decimal text, such as a float', () => {
    expect(
      mixDesignsFromCatalogRows(
        [{ ...row('a', COMPANY, 'x'), slump_cm: 12.5 }],
        COMPANY,
      ),
    ).toBeNull();
    for (const text of ['', '1e3', '-5', '12.', '.5', ' 12']) {
      expect(
        mixDesignsFromCatalogRows(
          [{ ...row('a', COMPANY, 'x'), strength_kg_cm2: text }],
          COMPANY,
        ),
      ).toBeNull();
    }
  });
});
