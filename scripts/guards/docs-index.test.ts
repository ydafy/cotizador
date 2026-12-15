import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { listRepoFiles } from './agent-instructions';
import {
  findGlossaryProblems,
  findMissingContainers,
  findUnlistedDocs,
  isCodeSource,
  isIndexedDoc,
  REQUIRED_TERMS,
} from './docs-index';

const root = join(import.meta.dir, '..', '..');

describe('docs index (probes)', () => {
  it('indexes every docs Markdown file except the index and single ADRs', () => {
    expect(
      [
        'docs/README.md',
        'docs/go-live.md',
        'docs/architecture/c4-containers.md',
        'docs/adr/README.md',
        'docs/adr/0001-record-decisions-as-adrs.md',
        'docs/adr/template.md',
        'docs/logo.svg',
        'odd/tasks/setup.md',
      ].filter(isIndexedDoc),
    ).toEqual([
      'docs/go-live.md',
      'docs/architecture/c4-containers.md',
      'docs/adr/README.md',
    ]);
  });

  it('reports each doc the index does not link', () => {
    expect(
      findUnlistedDocs({
        index: '- [Go-live](go-live.md): what production needs.\n',
        docs: ['docs/go-live.md', 'docs/glossary.md', 'docs/adr/README.md'],
      }),
    ).toEqual([
      'docs/README.md: does not link docs/glossary.md',
      'docs/README.md: does not link docs/adr/README.md',
    ]);
  });

  it('accepts ./ links, subfolders, and anchors', () => {
    expect(
      findUnlistedDocs({
        index:
          '[a](./go-live.md#accounts), [b](architecture/c4-containers.md), [c](adr/README.md)',
        docs: [
          'docs/go-live.md',
          'docs/architecture/c4-containers.md',
          'docs/adr/README.md',
        ],
      }),
    ).toEqual([]);
  });

  it('does not count a path in code font as a link', () => {
    expect(
      findUnlistedDocs({
        index: 'See `go-live.md`.',
        docs: ['docs/go-live.md'],
      }),
    ).toEqual(['docs/README.md: does not link docs/go-live.md']);
  });
});

const glossary = (...rows: string[]) =>
  [
    '| Término | Meaning | Code name | Status | Not to be confused with |',
    '| ------- | ------- | --------- | ------ | ----------------------- |',
    ...rows,
  ].join('\n');
const allTerms = REQUIRED_TERMS.map(
  (term) => `| ${term} | x. | \`${term}_x\` | proposed | y |`,
);

describe('glossary (probes)', () => {
  it('accepts proposed rows whose code names exist nowhere yet', () => {
    expect(
      findGlossaryProblems({ glossary: glossary(...allTerms), sources: [] }),
    ).toEqual([]);
  });

  it('reports each required term without a row', () => {
    expect(
      findGlossaryProblems({
        glossary: glossary(...allTerms.slice(2)),
        sources: [],
      }),
    ).toEqual([
      'docs/glossary.md: no row for "olla"',
      'docs/glossary.md: no row for "m³"',
    ]);
  });

  it('reports an in-code row whose identifier no source contains', () => {
    expect(
      findGlossaryProblems({
        glossary: glossary(
          ...allTerms,
          '| cotización | x. | `quotes`, `quote_id` | in code | y |',
          '| vigencia | x. | `valid_until` | in code | y |',
        ),
        sources: [
          'create table quotes (id uuid);',
          'type T = { my_valid_until: string }',
        ],
      }),
    ).toEqual([
      'docs/glossary.md: "cotización" is in code but `quote_id` is not in apps/, packages/, or supabase/',
      'docs/glossary.md: "vigencia" is in code but `valid_until` is not in apps/, packages/, or supabase/',
    ]);
  });

  it('accepts an in-code row whose identifiers a source contains', () => {
    expect(
      findGlossaryProblems({
        glossary: glossary(
          ...allTerms,
          '| cotización | x. | `quotes` table | in code | y |',
        ),
        sources: ['quotes: { Row: { id: string } }'],
      }),
    ).toEqual([]);
  });

  it('reports an unknown status and a row without a code name', () => {
    expect(
      findGlossaryProblems({
        glossary: glossary(
          ...allTerms,
          '| fibra | x. | `fiber_x` | done | y |',
          '| IVA | x. | none | proposed | y |',
        ),
        sources: [],
      }),
    ).toEqual([
      'docs/glossary.md: "fibra" has status "done", expected "proposed" or "in code"',
      'docs/glossary.md: "IVA" has no code name in code font',
    ]);
  });

  it('skips separator rows with column alignment', () => {
    const aligned = [
      '| Término | Meaning | Code name | Status | Not to be confused with |',
      '| :------ | :-----: | --------: | ------ | ----------------------- |',
      ...allTerms,
    ].join('\n');
    expect(findGlossaryProblems({ glossary: aligned, sources: [] })).toEqual(
      [],
    );
  });

  it('reads only tables whose header starts with Término', () => {
    const other = [
      '| Term | Status |',
      '| ---- | ------ |',
      '| x    | done   |',
    ].join('\n');
    expect(
      findGlossaryProblems({
        glossary: `${other}\n\n${glossary(...allTerms)}`,
        sources: [],
      }),
    ).toEqual([]);
  });

  it('searches code under apps, packages, and supabase only', () => {
    expect(
      [
        'apps/mobile/src/app/_layout.tsx',
        'packages/db-types/src/database.types.ts',
        'supabase/migrations/1_x.sql',
        'supabase/config.jsonc',
        'docs/glossary.md',
        'scripts/guards/docs-index.ts',
        'apps/mobile/assets/icon.png',
      ].filter(isCodeSource),
    ).toEqual([
      'apps/mobile/src/app/_layout.tsx',
      'packages/db-types/src/database.types.ts',
      'supabase/migrations/1_x.sql',
      'supabase/config.jsonc',
    ]);
  });
});

describe('container diagram (probes)', () => {
  it('names every app under apps/', () => {
    expect(
      findMissingContainers({
        diagram: 'mobile["apps/mobile"]',
        files: [
          'apps/mobile/package.json',
          'apps/admin/src/main.tsx',
          'apps/admin/package.json',
          'packages/db-types/package.json',
        ],
      }),
    ).toEqual(['docs/architecture/c4-containers.md: does not name apps/admin']);
  });

  it('accepts a diagram that names every app', () => {
    expect(
      findMissingContainers({
        diagram: 'apps/mobile and apps/admin',
        files: ['apps/mobile/a.ts', 'apps/admin/b.ts'],
      }),
    ).toEqual([]);
  });

  it('does not take apps/admin-web for apps/admin', () => {
    expect(
      findMissingContainers({
        diagram: 'apps/admin-web',
        files: ['apps/admin/b.ts'],
      }),
    ).toEqual(['docs/architecture/c4-containers.md: does not name apps/admin']);
  });
});

describe('docs index and glossary (repository)', () => {
  const repo = listRepoFiles(root);
  const read = (path: string) => readFileSync(join(root, path), 'utf8');

  it('links every doc from docs/README.md', () => {
    const docs = repo.filter(isIndexedDoc);
    expect(docs).toContain('docs/glossary.md');
    expect(findUnlistedDocs({ index: read('docs/README.md'), docs })).toEqual(
      [],
    );
  });

  it('names every app in the container diagram', () => {
    expect(
      findMissingContainers({
        diagram: read('docs/architecture/c4-containers.md'),
        files: repo,
      }),
    ).toEqual([]);
  });

  it('keeps the glossary rows true to the code', () => {
    expect(
      findGlossaryProblems({
        glossary: read('docs/glossary.md'),
        sources: repo.filter(isCodeSource).map(read),
      }),
    ).toEqual([]);
  });
});
