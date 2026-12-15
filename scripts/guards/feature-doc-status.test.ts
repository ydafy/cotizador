import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { listRepoFiles } from './agent-instructions';
import { findStatusProblems, isFeatureDocument } from './feature-doc-status';

const root = join(import.meta.dir, '..', '..');

const table = (...rows: string[]) =>
  [
    '## Tasks',
    '',
    '| ID  | Specs | Route  | Commit  |',
    '| --- | ----- | ------ | ------- |',
    ...rows,
    '',
    '## Log',
    '',
  ].join('\n');

describe('feature document status (probes)', () => {
  it('accepts active and closed after the title', () => {
    expect(
      findStatusProblems([
        { path: 'a.md', text: '# A\n\nStatus: active\n\nBody.\n' },
        { path: 'b.md', text: '# B\r\n\r\nStatus: closed\r\n' },
      ]),
    ).toEqual([]);
  });

  it('reports a closed document with a task row without a commit', () => {
    const open = table(
      '| T1  | S1    | worker | abc1234 |',
      '| T2  | S2    | worker |         |',
    );
    expect(
      findStatusProblems([
        { path: 'a.md', text: `# A\n\nStatus: closed\n\n${open}` },
        { path: 'b.md', text: `# B\n\nStatus: active\n\n${open}` },
      ]),
    ).toEqual([
      'a.md: is closed but task T2 has no commit: keep it active, or fill its Commit cell',
    ]);
  });

  it('accepts a closed document whose task rows all have a commit', () => {
    const done = table(
      '| T1  | S1    | worker | abc1234 |',
      '| T2  | S2    | parent | no commit: labels created with gh |',
    );
    expect(
      findStatusProblems([
        { path: 'a.md', text: `# A\n\nStatus: closed\n\n${done}` },
      ]),
    ).toEqual([]);
  });

  it('reads the Commit column by its header, not its position', () => {
    const text = [
      '# A',
      '',
      'Status: closed',
      '',
      '## Tasks',
      '',
      '| ID  | Commit | Notes |',
      '| --- | ------ | ----- |',
      '| T1  |        | done  |',
    ].join('\n');
    expect(findStatusProblems([{ path: 'a.md', text }])).toEqual([
      'a.md: is closed but task T1 has no commit: keep it active, or fill its Commit cell',
    ]);
  });

  it('reports a closed document whose task table has no Commit column', () => {
    const text = [
      '# A',
      '',
      'Status: closed',
      '',
      '## Tasks',
      '',
      '| ID  | Route  |',
      '| --- | ------ |',
      '| T1  | worker |',
    ].join('\n');
    expect(findStatusProblems([{ path: 'a.md', text }])).toEqual([
      'a.md: is closed but its task table has no Commit column',
    ]);
  });

  it('ignores tables outside the Tasks section', () => {
    const text = [
      '# A',
      '',
      'Status: closed',
      '',
      '## Specs',
      '',
      '| ID  | Commit |',
      '| --- | ------ |',
      '| T9  |        |',
    ].join('\n');
    expect(findStatusProblems([{ path: 'a.md', text }])).toEqual([]);
  });

  it('reports a missing line, another value, and a missing title', () => {
    expect(
      findStatusProblems([
        { path: 'a.md', text: '# A\n\nBody.\n' },
        { path: 'b.md', text: '# B\n\nStatus: done\n' },
        { path: 'c.md', text: '# C\n\nstatus: active\n' },
        { path: 'd.md', text: 'Status: active\n' },
        { path: 'e.md', text: '# E\n' },
      ]),
    ).toEqual([
      'a.md: needs "Status: active" or "Status: closed" after the title, found "Body."',
      'b.md: needs "Status: active" or "Status: closed" after the title, found "Status: done"',
      'c.md: needs "Status: active" or "Status: closed" after the title, found "status: active"',
      'd.md: does not start with a "# " title',
      'e.md: needs "Status: active" or "Status: closed" after the title, found ""',
    ]);
  });

  it('treats only Markdown files directly under odd/tasks as feature documents', () => {
    expect(
      [
        'odd/tasks/setup.md',
        'odd/tasks/old/x.md',
        'odd/notes.md',
        'odd/tasks/x.txt',
      ].filter(isFeatureDocument),
    ).toEqual(['odd/tasks/setup.md']);
  });
});

describe('feature document status (repository)', () => {
  it('gives every odd/tasks document a valid status line', () => {
    const files = listRepoFiles(root)
      .filter(isFeatureDocument)
      .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
    expect(files.length).toBeGreaterThan(0);
    expect(findStatusProblems(files)).toEqual([]);
  });
});
