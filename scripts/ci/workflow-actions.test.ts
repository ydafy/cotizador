import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { findUnpinnedActions, parseActionUses } from './workflow-actions';

// Every third-party action runs pinned to a full commit SHA with its release tag
// in a comment, so a moved tag cannot change what CI runs (odd/tasks/setup.md, S9).
const WORKFLOWS_DIR = join(import.meta.dir, '..', '..', '.github', 'workflows');

function readWorkflows() {
  return readdirSync(WORKFLOWS_DIR)
    .filter((file) => /\.ya?ml$/.test(file))
    .toSorted()
    .map((file) => ({
      file,
      text: readFileSync(join(WORKFLOWS_DIR, file), 'utf8'),
    }));
}

const SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1';

describe('parseActionUses', () => {
  test('reads the action, the ref and the tag comment of each uses line', () => {
    const text = [
      'steps:',
      `  - uses: actions/checkout@${SHA} # v7.0.1`,
      '  # - uses: commented/out@v1',
      '  - name: setup',
      '    uses: oven-sh/setup-bun@v2',
      '  - uses: "owner/repo/sub@abc"',
    ].join('\n');
    expect(parseActionUses(text)).toEqual([
      { line: 2, action: 'actions/checkout', ref: SHA, tag: 'v7.0.1' },
      { line: 5, action: 'oven-sh/setup-bun', ref: 'v2', tag: undefined },
      { line: 6, action: 'owner/repo', ref: 'abc', tag: undefined },
    ]);
  });

  test('returns an empty ref without @ and skips local and docker actions', () => {
    const text = [
      '  - uses: owner/repo',
      '  - uses: ./.github/workflows/deploy.yml',
      '  - uses: docker://alpine:3.20',
    ].join('\n');
    expect(parseActionUses(text)).toEqual([
      { line: 1, action: 'owner/repo', ref: '', tag: undefined },
    ]);
  });
});

describe('findUnpinnedActions', () => {
  test('accepts a full SHA with an exact release tag comment', () => {
    expect(
      findUnpinnedActions(
        'ci.yml',
        `  - uses: actions/checkout@${SHA} # v7.0.1`,
      ),
    ).toEqual([]);
  });

  test('names every action that is not pinned to a SHA with its tag', () => {
    const text = [
      '  - uses: actions/checkout@v7',
      `  - uses: actions/checkout@${SHA}`,
      `  - uses: actions/checkout@${SHA.slice(0, 7)} # v7.0.1`,
      `  - uses: actions/checkout@${SHA} # v7`,
      '  - uses: owner/repo',
    ].join('\n');
    expect(findUnpinnedActions('ci.yml', text)).toEqual([
      'ci.yml:1: actions/checkout@v7 is not pinned to a full commit SHA with "# vX.Y.Z".',
      `ci.yml:2: actions/checkout@${SHA} is not pinned to a full commit SHA with "# vX.Y.Z".`,
      `ci.yml:3: actions/checkout@${SHA.slice(0, 7)} is not pinned to a full commit SHA with "# vX.Y.Z".`,
      `ci.yml:4: actions/checkout@${SHA} is not pinned to a full commit SHA with "# vX.Y.Z".`,
      'ci.yml:5: owner/repo@ is not pinned to a full commit SHA with "# vX.Y.Z".',
    ]);
  });
});

describe('.github/workflows', () => {
  test('has workflows with actions to check', () => {
    const uses = readWorkflows().flatMap(({ text }) => parseActionUses(text));
    expect(uses.length).toBeGreaterThan(0);
  });

  test('pins every third-party action to a full commit SHA with its release tag', () => {
    const errors = readWorkflows().flatMap(({ file, text }) =>
      findUnpinnedActions(file, text),
    );
    expect(errors).toEqual([]);
  });

  // Without a version, setup-bun falls back to the latest release when
  // package.json has no packageManager field, so every step names the file.
  test('reads the Bun version from package.json in every setup-bun step', () => {
    const unpinned = readWorkflows().flatMap(({ file, text }) => {
      const lines = text.split(/\r?\n/);
      return parseActionUses(text)
        .filter((use) => use.action === 'oven-sh/setup-bun')
        .filter(
          (use) =>
            lines[use.line]?.trim() !== 'with:' ||
            lines[use.line + 1]?.trim() !== 'bun-version-file: package.json',
        )
        .map((use) => `${file}:${use.line}`);
    });
    expect(unpinned).toEqual([]);
  });

  test('uses one commit and tag per action across all workflows', () => {
    const pins = new Map<string, Set<string>>();
    for (const { text } of readWorkflows()) {
      for (const use of parseActionUses(text)) {
        const set = pins.get(use.action) ?? new Set<string>();
        set.add(`${use.ref} # ${use.tag ?? ''}`);
        pins.set(use.action, set);
      }
    }
    const conflicting = [...pins].filter(([, set]) => set.size > 1);
    expect(conflicting).toEqual([]);
  });
});
