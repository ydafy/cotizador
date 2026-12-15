import { describe, expect, it } from 'bun:test';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  checkLineBudget,
  collectInstructionFiles,
  countLines,
  extractPathReferences,
  extractScriptReferences,
  findBrokenReferences,
  findStaleAllowlistEntries,
  listRepoFiles,
  NOT_IN_REPO,
  readLineBudget,
  readWorkspaceScripts,
  type InstructionFile,
} from './agent-instructions';

const root = join(import.meta.dir, '..', '..');

// Probes: a small fake repository proves each check can fail.
const repoFiles = [
  'AGENTS.md',
  'docs/go-live.md',
  'apps/mobile/app.json',
  'apps/mobile/src/theme/index.ts',
  'apps/admin/src/main.tsx',
  'apps/mobile/src/main.tsx',
  'odd/tasks/setup.md',
];
const scripts = new Map([
  ['', new Set(['check', 'test:db'])],
  ['@cotizador/mobile', new Set(['typecheck'])],
]);
const check = (path: string, text: string) =>
  findBrokenReferences({
    files: [{ path, text }],
    repoFiles,
    scripts,
    notInRepo: { 'origin/main': 'Git remote-tracking branch' },
  });

describe('agent instruction references (probes)', () => {
  it('reports a cited path that does not exist', () => {
    expect(check('AGENTS.md', 'Read `docs/missing.md`.')).toEqual([
      'AGENTS.md: path `docs/missing.md` does not exist',
    ]);
  });

  it('reports a path cited in a docs subfolder that does not exist', () => {
    expect(
      check(
        'docs/adr/README.md',
        'See `docs/go-live.md` and `supabase/missing.sql`.',
      ),
    ).toEqual([
      'docs/adr/README.md: path `supabase/missing.sql` does not exist',
    ]);
  });

  it('reports a cited script that no package.json defines', () => {
    expect(check('AGENTS.md', 'Run `bun run fake:script`.')).toEqual([
      'AGENTS.md: script `fake:script` is not in the root package.json',
    ]);
  });

  it('reports a script missing from the filtered workspace', () => {
    expect(
      check('AGENTS.md', '`bun run --filter @cotizador/mobile check`'),
    ).toEqual([
      'AGENTS.md: script `check` is not in the @cotizador/mobile package.json',
    ]);
  });

  it('reports a path git does not see, such as a gitignored file', () => {
    expect(check('AGENTS.md', 'Edit `apps/mobile/.env`.')).toEqual([
      'AGENTS.md: path `apps/mobile/.env` does not exist',
    ]);
  });

  it('reports a glob that matches no file', () => {
    expect(check('AGENTS.md', '`apps/mobile/src/*.missing.ts`')).toEqual([
      'AGENTS.md: path `apps/mobile/src/*.missing.ts` does not exist',
    ]);
  });

  it('accepts existing paths, directories, globs, and scripts', () => {
    const text = [
      '`docs/go-live.md`, `apps/mobile/`, `bun run check`,',
      '`bun run --filter @cotizador/mobile typecheck`, `bun run test:db`, `odd/tasks/*.md`.',
    ].join('\n');
    expect(check('AGENTS.md', text)).toEqual([]);
  });

  it('resolves paths relative to the citing file', () => {
    expect(check('apps/mobile/AGENTS.md', '`src/theme/index.ts`')).toEqual([]);
  });

  it('accepts a bare file name only when exactly one file has it', () => {
    expect(
      check('docs/go-live.md', '`app.json`, `main.tsx`, `eas.json`'),
    ).toEqual([
      'docs/go-live.md: path `main.tsx` does not exist',
      'docs/go-live.md: path `eas.json` does not exist',
    ]);
  });

  it('does not accept a bare name that differs only in case', () => {
    expect(check('docs/go-live.md', '`App.json`')).toEqual([
      'docs/go-live.md: path `App.json` does not exist',
    ]);
  });

  it('resolves a ./ or ../ path only from the citing file', () => {
    const text = [
      '[a](../go-live.md), [b](../../odd/tasks/setup.md),',
      '[c](../odd/tasks/setup.md), `./nope.md`',
    ].join('\n');
    expect(check('docs/adr/0001.md', text)).toEqual([
      'docs/adr/0001.md: path `./nope.md` does not exist',
      'docs/adr/0001.md: path `../odd/tasks/setup.md` does not exist',
    ]);
  });

  it('skips placeholders, URLs, packages, bare extensions, and listed paths', () => {
    const text = [
      '`odd/tasks/<feature>.md`, `https://supabase.com/docs`,',
      '`@sentry/react-native@8.28.1`, `.md`, `origin/main`, `bun run --filter <package> typecheck`',
    ].join('\n');
    expect(check('AGENTS.md', text)).toEqual([]);
  });

  it('checks paths inside commands only when they start at a top-level entry', () => {
    expect(
      check('AGENTS.md', '`bun test docs/nope.ts` and `gh api repos/x/y`'),
    ).toEqual(['AGENTS.md: path `docs/nope.ts` does not exist']);
  });

  it('skips an app route but checks a slash path into the repository', () => {
    expect(
      check(
        'docs/go-live.md',
        'Open `/cotizar`, `/login`, or `/docs/nope.md`.',
      ),
    ).toEqual(['docs/go-live.md: path `/docs/nope.md` does not exist']);
  });

  it('strips sentence punctuation from a cited path', () => {
    expect(extractPathReferences('See `docs/go-live.md`.')).toEqual([
      'docs/go-live.md',
    ]);
  });

  it('reads scripts with and without a workspace filter', () => {
    expect(
      extractScriptReferences(
        'bun run check. `bun run --filter @cotizador/mobile typecheck`',
      ),
    ).toEqual([
      { workspace: '', script: 'check' },
      { workspace: '@cotizador/mobile', script: 'typecheck' },
    ]);
  });

  it('reports an allowlist entry no file cites anymore', () => {
    const files: InstructionFile[] = [{ path: 'AGENTS.md', text: 'none' }];
    expect(
      findStaleAllowlistEntries(files, { 'C:/dev/cotizador': 'main checkout' }),
    ).toEqual(['C:/dev/cotizador']);
  });

  it('collects every Markdown file of our own skills, not vendor ones', () => {
    const fake = mkdtempSync(join(tmpdir(), 'agent-instructions-'));
    try {
      const files = [
        '.agents/skills/own/SKILL.md',
        '.agents/skills/own/references/x.md',
        '.agents/skills/own/references/y.json',
        '.agents/skills/vendor/SKILL.md',
        '.agents/skills/vendor/references/z.md',
      ];
      writeFileSync(
        join(fake, 'skills-lock.json'),
        JSON.stringify({ skills: { vendor: {} } }),
      );
      for (const file of files) {
        mkdirSync(dirname(join(fake, file)), { recursive: true });
        writeFileSync(join(fake, file), 'text');
      }
      expect(
        collectInstructionFiles(fake, files).map((file) => file.path),
      ).toEqual([
        '.agents/skills/own/SKILL.md',
        '.agents/skills/own/references/x.md',
      ]);
    } finally {
      rmSync(fake, { recursive: true, force: true });
    }
  });

  it('collects every AGENTS.md and every Markdown file under docs', () => {
    const fake = mkdtempSync(join(tmpdir(), 'agent-instructions-'));
    try {
      const files = [
        'AGENTS.md',
        'apps/mobile/AGENTS.md',
        'docs/go-live.md',
        'docs/adr/README.md',
        'docs/adr/diagram.svg',
        'README.md',
      ];
      writeFileSync(
        join(fake, 'skills-lock.json'),
        JSON.stringify({ skills: {} }),
      );
      for (const file of files) {
        mkdirSync(dirname(join(fake, file)), { recursive: true });
        writeFileSync(join(fake, file), 'text');
      }
      expect(
        collectInstructionFiles(fake, files).map((file) => file.path),
      ).toEqual([
        'AGENTS.md',
        'apps/mobile/AGENTS.md',
        'docs/adr/README.md',
        'docs/go-live.md',
      ]);
    } finally {
      rmSync(fake, { recursive: true, force: true });
    }
  });

  it('reads the line budget from the maintainer note', () => {
    expect(readLineBudget('Keep this file at most 120 lines. -->')).toBe(120);
    expect(readLineBudget('Keep it at most 80 lines')).toBe(80);
    expect(readLineBudget('Keep it short.')).toBeUndefined();
  });

  it('reports a file over its line budget', () => {
    expect(checkLineBudget('Keep this file at most 3 lines\nb\nc\nd\n')).toBe(
      '4 lines, over the budget of 3',
    );
  });

  it('accepts a file at its line budget', () => {
    expect(
      checkLineBudget('Keep this file at most 3 lines\nb\nc\n'),
    ).toBeUndefined();
  });

  it('reports a missing budget note', () => {
    expect(checkLineBudget('Keep it short.\n')).toBe(
      'no "Keep this file at most N lines" note',
    );
  });

  it('reports a budget over the 200-line maximum', () => {
    expect(checkLineBudget('Keep this file at most 201 lines\n')).toBe(
      'the budget of 201 lines is over the 200-line maximum',
    );
  });

  it('counts lines without the trailing newline', () => {
    expect(countLines('a\r\nb\n')).toBe(2);
  });
});

describe('agent instruction references (repository)', () => {
  const repo = listRepoFiles(root);
  const files = collectInstructionFiles(root, repo);

  it('covers every AGENTS.md file, every local skill, and every docs file', () => {
    const paths = files.map((file) => file.path);
    expect(paths).toContain('AGENTS.md');
    expect(paths).toContain('docs/go-live.md');
    expect(paths).toContain('docs/adr/README.md');
    expect(paths).toContain('.agents/skills/technical-writing/SKILL.md');
    expect(paths).not.toContain('.agents/skills/pr-review-discipline/SKILL.md');
  });

  it('cites only paths and scripts that exist', () => {
    expect(
      findBrokenReferences({
        files,
        repoFiles: repo,
        scripts: readWorkspaceScripts(root),
        notInRepo: NOT_IN_REPO,
      }),
    ).toEqual([]);
  });

  it('keeps every allowlisted path cited', () => {
    expect(findStaleAllowlistEntries(files, NOT_IN_REPO)).toEqual([]);
  });

  it('keeps every AGENTS.md within its line budget', () => {
    for (const file of repo.filter(
      (path) => path === 'AGENTS.md' || path.endsWith('/AGENTS.md'),
    )) {
      if (file.startsWith('.agents/')) continue;
      const text = readFileSync(join(root, file), 'utf8');
      expect({ file, problem: checkLineBudget(text) }).toEqual({
        file,
        problem: undefined,
      });
    }
  });
});
