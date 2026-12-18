import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  COMMAND_PATHS,
  CONTROL_PATHS,
  EMPTY_CONTROL_PATHS,
  LEFT_OUT,
  NOT_A_JSON_OBJECT,
  decideGuard,
  isControlPath,
  manifestControlChanged,
  runLive,
  type Exec,
  type GuardState,
} from './controls-guard';

const SCRIPT = join(import.meta.dir, 'controls-guard.ts');
const REPO_ROOT = join(import.meta.dir, '..', '..');

const NO_CONTROL = 'no control path changed: no maintainer approval needed\n';
const APPROVED =
  'changes a control path and has the maintainer-approved label\n';
const ASK = (pr: number) =>
  `waiting for the maintainer's approval: the maintainer reviews this pull request and runs \`gh pr edit ${pr} --add-label maintainer-approved\`\n`;
const MANIFEST = (path: string, fields = 'scripts') =>
  `control path: ${path} (${fields} changed)`;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function runCli(args: string[]) {
  const run = Bun.spawnSync(['bun', SCRIPT, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: run.exitCode,
    stdout: run.stdout.toString(),
    stderr: run.stderr.toString(),
  };
}

function scratch() {
  const root = mkdtempSync(join(tmpdir(), 'controls-guard-'));
  roots.push(root);
  return root;
}

function decide(state: Partial<GuardState>) {
  const file = join(scratch(), 'state.json');
  writeFileSync(file, JSON.stringify({ pr: 7, labels: [], ...state }));
  return runCli(['--input', file]);
}

function trackedFiles() {
  const run = Bun.spawnSync(['git', 'ls-files', '-z'], {
    cwd: REPO_ROOT,
    stdout: 'pipe',
  });
  return run.stdout.toString().split('\0').filter(Boolean);
}

// A control inside a left-out folder such as `scripts/verify/**` is carved
// out by a CONTROL_PATHS entry under that folder: an exact path or a pattern,
// so a new `<name>.harness.ts` does not break the left-out check.
function isCarvedOut(path: string): boolean {
  return Object.keys(LEFT_OUT).some((leftOut) => {
    if (!leftOut.endsWith('/**')) return false;
    const folder = leftOut.slice(0, -2);
    return (
      path.startsWith(folder) &&
      CONTROL_PATHS.some(
        (control) =>
          control.startsWith(folder) && new Bun.Glob(control).match(path),
      )
    );
  });
}

describe('control paths', () => {
  it('lists every command path among the control paths too', () => {
    expect(
      COMMAND_PATHS.filter((path) => !CONTROL_PATHS.includes(path)),
    ).toEqual([]);
  });

  const controls = [
    // GitHub settings and workflows.
    '.github/workflows/ci.yml',
    '.github/workflows/controls-guard.yml',
    '.github/pull_request_template.md',
    // Git hooks.
    '.husky/pre-push',
    '.husky/commit-msg',
    // CI scripts and repository guards.
    'scripts/ci/coderabbit-gate.ts',
    'scripts/ci/controls-guard.ts',
    'scripts/guards/agent-instructions.ts',
    // What the pre-push hook runs.
    'scripts/dev/review-local.ts',
    // What the required database job runs.
    'scripts/dev/database-types.ts',
    'scripts/verify/run-harnesses.ts',
    'scripts/verify/rls-matrix.harness.ts',
    // CodeRabbit rules.
    '.coderabbit.yaml',
    // Lint configs, root and nested.
    'oxlint.config.ts',
    'apps/admin/oxlint.config.ts',
    'packages/design-tokens/oxlint.config.ts',
    '.oxlintrc.json',
    'apps/mobile/.oxlintrc.json',
    // Type check configs, root and nested.
    'tsconfig.json',
    'e2e/tsconfig.json',
    'apps/admin/tsconfig.app.json',
    'tooling/typescript/base.json',
    'tooling/typescript/package.json',
    // Format configs, root and nested.
    '.prettierrc.js',
    'apps/admin/.prettierrc.json',
    '.prettierignore',
    'apps/mobile/.prettierignore',
    'prettier.config.mjs',
    'packages/pricing/prettier.config.ts',
    // Task runner, migration lint, end-to-end tests, mobile release.
    'turbo.json',
    'turbo.jsonc',
    'apps/admin/turbo.jsonc',
    'apps/admin/turbo.json',
    'packages/design-tokens/turbo.json',
    '.squawk.toml',
    'playwright.config.ts',
    'apps/mobile/.eas/workflows/release-production.yml',
    'apps/mobile/.eas/workflows/nested/build.yml',
    // Bun settings.
    'bunfig.toml',
    // Renovate's update rules.
    'renovate.json',
    // Agent instructions and harness.
    'AGENTS.md',
    'apps/admin/AGENTS.md',
    '.pi/agents/pr-reviewer.md',
    // Other agents' instructions and settings, and lint-staged's commands.
    'CLAUDE.md',
    'apps/admin/CLAUDE.md',
    '.claude/settings.json',
    '.lintstagedrc.json',
    'apps/mobile/.lintstagedrc.js',
    'lint-staged.config.mjs',
    'package.yaml',
    'apps/admin/package.yml',
    'apps/admin/.claude/settings.json',
    '.mcp.json',
    'apps/mobile/.mcp.json',
    'CLAUDE.local.md',
    // The vendor skill and its pin.
    'skills-lock.json',
    '.agents/skills/pr-review-discipline/SKILL.md',
    '.agents/skills/pr-review-discipline/references/six-fold-evaluation.md',
    '.agents/skills/pr-review-discipline/AGENTS.md',
    // Bun's patches of dependencies (patchedDependencies), wherever they are.
    'patches/zod@4.0.0.patch',
    'zod@4.0.0.patch',
    'packages/pricing/fixes/zod@4.0.0.patch',
    // A patch inside our own skills too: patchedDependencies can point there.
    '.agents/skills/technical-writing/fix.patch',
    // Every other file that runs commands counts inside our own skills too
    // (COMMAND_PATHS).
    '.agents/skills/technical-writing/.lintstagedrc.json',
    '.agents/skills/technical-writing/lint-staged.config.mjs',
    '.agents/skills/technical-writing/package.yaml',
    '.agents/skills/technical-writing/package.yml',
    '.agents/skills/technical-writing/.npmrc',
    '.agents/skills/technical-writing/.claude/settings.json',
    '.agents/skills/technical-writing/.mcp.json',
    // Bun reads .npmrc, which can change the registry, at any depth.
    '.npmrc',
    'apps/admin/.npmrc',
  ];
  for (const path of controls)
    it(`matches ${path}`, () => expect(isControlPath(path)).toBe(true));

  const notControls = [
    'docs/github.md',
    'github/workflows/ci.yml',
    'scripts/cix.ts',
    'scripts/ci.ts',
    'scripts/dev/review-local.test.ts',
    'scripts/dev/pre-push-hook.test.ts',
    'scripts/dev/worktree-clean.ts',
    'scripts/dev/database-types.test.ts',
    'scripts/verify/README.md',
    'scripts/verify/run-harnesses.test.ts',
    'docs/AGENTS.md.bak',
    'docs/my-AGENTS.md',
    'apps/admin/tsconfig-notes.md',
    'apps/admin/src/oxlint-rules.ts',
    'docs/prettier.md',
    'docs/turbo.json.md',
    'docs/turbo.jsonc.md',
    'docs/renovate.json.md',
    'apps/admin/renovate.json',
    'e2e/playwright.config.ts',
    'apps/mobile/eas.json',
    'apps/mobile/.eas/build.yml',
    'tooling.md',
    // package.json counts only through its control fields.
    'package.json',
    'docs/patches/notes.md',
    'apps/admin/package.json',
    'bun.lock',
    // Our own skills, even their AGENTS.md files.
    '.agents/skills/technical-writing/SKILL.md',
    '.agents/skills/engineering-principles/AGENTS.md',
    '.agents/skills/engineering-principles/CLAUDE.md',
    '.agents/skills/pr-review-discipline-fork/SKILL.md',
    // Left out on purpose (LEFT_OUT).
    '.gitignore',
    'apps/mobile/.gitignore',
    '.editorconfig',
    '.gitattributes',
    'supabase/config.jsonc',
  ];
  for (const path of notControls)
    it(`does not match ${path}`, () => expect(isControlPath(path)).toBe(false));

  it('lists only patterns that match a tracked file, other than the ones allowed to be empty', () => {
    const tracked = trackedFiles();
    const unmatched = CONTROL_PATHS.filter(
      (pattern) => !tracked.some((path) => new Bun.Glob(pattern).match(path)),
    );
    expect(unmatched).toEqual(Object.keys(EMPTY_CONTROL_PATHS));
  });

  it('allows a pattern to be empty only while it matches nothing, with a reason', () => {
    const tracked = trackedFiles();
    for (const [pattern, reason] of Object.entries(EMPTY_CONTROL_PATHS)) {
      expect(CONTROL_PATHS).toContain(pattern);
      expect(reason.trim()).not.toBe('');
      expect(
        tracked.filter((path) => new Bun.Glob(pattern).match(path)),
      ).toEqual([]);
    }
  });

  it('carves a control out of a left-out folder by name or by its own pattern', () => {
    expect(isCarvedOut('scripts/verify/run-harnesses.ts')).toBe(true);
    expect(isCarvedOut('scripts/verify/rls-matrix.harness.ts')).toBe(true);
    expect(isCarvedOut('scripts/verify/README.md')).toBe(false);
    expect(isCarvedOut('scripts/dev/review-local.ts')).toBe(true);
    expect(isCarvedOut('scripts/dev/worktree-clean.ts')).toBe(false);
  });

  it('leaves out every tracked file a LEFT_OUT pattern matches, other than a named control', () => {
    const tracked = trackedFiles();
    const leftOut = tracked.filter((path) =>
      Object.keys(LEFT_OUT).some((pattern) =>
        new Bun.Glob(pattern).match(path),
      ),
    );
    expect(leftOut.length).toBeGreaterThan(0);
    expect(
      leftOut.filter((path) => isControlPath(path) && !isCarvedOut(path)),
    ).toEqual([]);
    for (const reason of Object.values(LEFT_OUT))
      expect(reason.trim()).not.toBe('');
  });

  it('records why apps/mobile/eas.json is left out', () => {
    expect(LEFT_OUT['apps/mobile/eas.json']).toBe(
      'app build config, not enforcement',
    );
    expect(isControlPath('apps/mobile/eas.json')).toBe(false);
  });
});

const manifest = (fields: object) => JSON.stringify(fields, null, 2);

describe('manifestControlChanged', () => {
  const base = manifest({
    name: 'cotizador',
    scripts: { check: 'turbo run lint', test: 'bun test scripts' },
    'lint-staged': { '*.ts': ['oxlint --fix', 'prettier --write'] },
    devDependencies: { oxlint: '1.97.0' },
  });

  it('ignores a change to dependencies only', () => {
    const head = manifest({
      name: 'cotizador',
      scripts: { check: 'turbo run lint', test: 'bun test scripts' },
      'lint-staged': { '*.ts': ['oxlint --fix', 'prettier --write'] },
      devDependencies: { oxlint: '1.98.0', zod: '4.0.0' },
    });
    expect(manifestControlChanged(base, head)).toBe(false);
  });

  it('ignores the order of the keys', () => {
    const head = manifest({
      devDependencies: { oxlint: '1.97.0' },
      'lint-staged': { '*.ts': ['oxlint --fix', 'prettier --write'] },
      scripts: { test: 'bun test scripts', check: 'turbo run lint' },
      name: 'cotizador',
    });
    expect(manifestControlChanged(base, head)).toBe(false);
  });

  it('counts a changed script', () => {
    const head = manifest({
      name: 'cotizador',
      scripts: { check: 'turbo run typecheck', test: 'bun test scripts' },
      'lint-staged': { '*.ts': ['oxlint --fix', 'prettier --write'] },
      devDependencies: { oxlint: '1.97.0' },
    });
    expect(manifestControlChanged(base, head)).toBe(true);
  });

  it('counts a changed lint-staged entry', () => {
    const head = manifest({
      name: 'cotizador',
      scripts: { check: 'turbo run lint', test: 'bun test scripts' },
      'lint-staged': { '*.ts': ['prettier --write'] },
      devDependencies: { oxlint: '1.97.0' },
    });
    expect(manifestControlChanged(base, head)).toBe(true);
  });

  it('counts a changed prettier field', () => {
    const before = manifest({ prettier: { semi: false }, version: '1.0.0' });
    const after = manifest({ prettier: { semi: true }, version: '1.0.0' });
    expect(manifestControlChanged(before, after)).toBe(true);
    expect(manifestControlChanged(null, after)).toBe(true);
    expect(
      manifestControlChanged(
        before,
        manifest({ prettier: { semi: false }, version: '1.1.0' }),
      ),
    ).toBe(false);
  });

  it('counts a changed supply-chain field: trustedDependencies, overrides, resolutions, patchedDependencies', () => {
    const fields = {
      trustedDependencies: ['esbuild'],
      overrides: { zod: '4.0.0' },
      resolutions: { zod: '4.0.0' },
      patchedDependencies: { 'zod@4.0.0': 'patches/zod@4.0.0.patch' },
    };
    for (const [field, value] of Object.entries(fields)) {
      const before = manifest({ name: 'cotizador' });
      const after = manifest({ name: 'cotizador', [field]: value });
      expect(manifestControlChanged(before, after)).toBe(true);
      expect(manifestControlChanged(after, before)).toBe(true);
      expect(manifestControlChanged(after, after)).toBe(false);
    }
  });

  it('counts a removed scripts field', () => {
    const head = manifest({
      name: 'cotizador',
      'lint-staged': { '*.ts': ['oxlint --fix', 'prettier --write'] },
    });
    expect(manifestControlChanged(base, head)).toBe(true);
  });

  it('counts an added package.json only when it has scripts or lint-staged', () => {
    expect(manifestControlChanged(null, manifest({ scripts: {} }))).toBe(true);
    expect(
      manifestControlChanged(null, manifest({ 'lint-staged': { '*': 'x' } })),
    ).toBe(true);
    expect(
      manifestControlChanged(null, manifest({ name: '@cotizador/pricing' })),
    ).toBe(false);
  });

  it('counts a deleted package.json only when it had scripts or lint-staged', () => {
    expect(manifestControlChanged(base, null)).toBe(true);
    expect(manifestControlChanged(manifest({ private: true }), null)).toBe(
      false,
    );
  });

  it('counts a package.json it cannot read as a control', () => {
    expect(manifestControlChanged(base, '{ not json')).toBe(true);
    expect(manifestControlChanged('[1, 2]', base)).toBe(true);
  });
});

// The first line for a changed apps/admin/package.json with these fields.
const firstAdminLine = (fields: GuardState['manifestFields']) =>
  decideGuard({
    pr: 9,
    files: ['apps/admin/package.json'],
    labels: [],
    manifestControls: ['apps/admin/package.json'],
    manifestFields: fields,
  }).lines[0];

describe('decideGuard', () => {
  it('names each control path once, in order, and the label command', () => {
    expect(
      decideGuard({
        pr: 9,
        files: ['AGENTS.md', 'docs/a.md', '.husky/pre-push', 'AGENTS.md'],
        labels: ['coderabbit'],
      }),
    ).toEqual({
      exitCode: 1,
      lines: [
        'control path: AGENTS.md',
        'control path: .husky/pre-push',
        ASK(9).trimEnd(),
      ],
    });
  });

  it('names the manifest fields that changed', () => {
    const cases: [string[], string][] = [
      [['prettier'], 'prettier'],
      [['trustedDependencies'], 'trustedDependencies'],
      [['scripts', 'overrides'], 'scripts, overrides'],
    ];
    for (const [fields, text] of cases)
      expect(
        decideGuard({
          pr: 9,
          files: ['apps/admin/package.json'],
          labels: [],
          manifestControls: ['apps/admin/package.json'],
          manifestFields: { 'apps/admin/package.json': fields },
        }),
      ).toEqual({
        exitCode: 1,
        lines: [MANIFEST('apps/admin/package.json', text), ASK(9).trimEnd()],
      });
  });

  it('says a side is not a JSON object only for the explicit marker', () => {
    expect(
      firstAdminLine({ 'apps/admin/package.json': NOT_A_JSON_OBJECT }),
    ).toBe('control path: apps/admin/package.json (not a JSON object)');
    // An empty list names no field, so it gets the generic line.
    expect(firstAdminLine({ 'apps/admin/package.json': [] })).toBe(
      'control path: apps/admin/package.json (a control field changed)',
    );
  });

  it('says a control field changed when the state does not name the fields', () => {
    expect(
      decideGuard({
        pr: 9,
        files: ['package.json'],
        labels: [],
        manifestControls: ['package.json'],
      }).lines,
    ).toEqual([
      'control path: package.json (a control field changed)',
      ASK(9).trimEnd(),
    ]);
  });
});

describe('controls-guard CLI', () => {
  it('fails closed with 2 on a non-numeric --pr', () => {
    const run = runCli(['--pr', 'abc']);
    expect(run.exitCode).toBe(2);
    expect(run.stdout).toBe('');
    expect(run.stderr).toContain('GH_REPO and a numeric --pr are required');
  });

  it('fails closed with 2 on an unreadable or incomplete --input state', () => {
    const file = join(scratch(), 'state.json');
    writeFileSync(file, '{ not json');
    const broken = runCli(['--input', file]);
    expect(broken.exitCode).toBe(2);
    expect(broken.stdout).toBe('');
    expect(broken.stderr).not.toBe('');
    writeFileSync(file, JSON.stringify({ pr: 7, labels: [] }));
    const missing = runCli(['--input', file]);
    expect(missing.exitCode).toBe(2);
    expect(missing.stdout).toBe('');
    expect(missing.stderr).not.toBe('');
  });

  it('fails a control path without the label, naming the path and the label command', () => {
    expect(decide({ files: ['.github/workflows/ci.yml'] })).toEqual({
      exitCode: 1,
      stdout: `control path: .github/workflows/ci.yml\n${ASK(7)}`,
      stderr: '',
    });
  });

  it('passes a control path with the maintainer-approved label', () => {
    expect(
      decide({
        files: ['.github/workflows/ci.yml'],
        labels: ['coderabbit', 'maintainer-approved'],
        approval: {
          headSha: 'h'.repeat(40),
          headSeenAt: '2026-12-15T10:00:00Z',
          labeledAt: '2026-12-15T10:05:00Z',
        },
      }),
    ).toEqual({ exitCode: 0, stdout: APPROVED, stderr: '' });
  });

  it('passes a pull request with no control path', () => {
    expect(
      decide({ files: ['apps/admin/src/main.tsx', 'docs/github.md'] }),
    ).toEqual({ exitCode: 0, stdout: NO_CONTROL, stderr: '' });
  });

  it('passes a pull request with no changed file', () => {
    expect(decide({ files: [] })).toEqual({
      exitCode: 0,
      stdout: NO_CONTROL,
      stderr: '',
    });
  });

  it('fails a package.json whose scripts or lint-staged changed', () => {
    expect(
      decide({
        files: ['package.json', 'docs/a.md'],
        manifestControls: ['package.json'],
        manifestFields: { 'package.json': ['scripts'] },
      }),
    ).toEqual({
      exitCode: 1,
      stdout: `${MANIFEST('package.json')}\n${ASK(7)}`,
      stderr: '',
    });
  });

  it('lists only the control paths of a mixed pull request', () => {
    expect(
      decide({
        files: [
          'docs/worktrees.md',
          'scripts/ci/controls-guard.ts',
          'scripts/cix.ts',
          'apps/admin/tsconfig.json',
          '.agents/skills/technical-writing/SKILL.md',
          '.agents/skills/pr-review-discipline/SKILL.md',
          '.pi/agents/pr-reviewer.md',
        ],
        labels: ['maintainer-approved-later'],
      }),
    ).toEqual({
      exitCode: 1,
      stdout:
        'control path: scripts/ci/controls-guard.ts\n' +
        'control path: apps/admin/tsconfig.json\n' +
        'control path: .agents/skills/pr-review-discipline/SKILL.md\n' +
        'control path: .pi/agents/pr-reviewer.md\n' +
        ASK(7),
      stderr: '',
    });
  });

  it('fails closed with 2 on a malformed manifestFields, naming the expected shape', () => {
    const STATE_ERROR =
      'the state needs pr (an integer), files and labels (string arrays), and optional manifestControls (a string array), manifestFields (by path, a string array or "not-a-json-object") and approval\n';
    const malformed: unknown[] = [
      'scripts',
      ['scripts'],
      { 'package.json': 'scripts' },
      { 'package.json': 5 },
      { 'package.json': { scripts: true } },
      { 'package.json': ['scripts', 1] },
    ];
    const file = join(scratch(), 'state.json');
    for (const manifestFields of malformed) {
      writeFileSync(
        file,
        JSON.stringify({
          pr: 7,
          labels: [],
          files: ['package.json'],
          manifestControls: ['package.json'],
          manifestFields,
        }),
      );
      expect(runCli(['--input', file])).toEqual({
        exitCode: 2,
        stdout: '',
        stderr: STATE_ERROR,
      });
    }
  });

  it('reads a saved state with the not-a-JSON-object marker or without manifestFields', () => {
    expect(
      decide({
        files: ['package.json'],
        manifestControls: ['package.json'],
        manifestFields: { 'package.json': NOT_A_JSON_OBJECT },
      }),
    ).toEqual({
      exitCode: 1,
      stdout: `control path: package.json (not a JSON object)\n${ASK(7)}`,
      stderr: '',
    });
    expect(
      decide({ files: ['package.json'], manifestControls: ['package.json'] }),
    ).toEqual({
      exitCode: 1,
      stdout: `control path: package.json (a control field changed)\n${ASK(7)}`,
      stderr: '',
    });
  });

  const USAGE =
    'usage: bun scripts/ci/controls-guard.ts --pr <number>\n' +
    '       bun scripts/ci/controls-guard.ts --input <state.json>\n';

  it('rejects an unknown option with the usage', () => {
    expect(runCli(['--bogus'])).toEqual({
      exitCode: 2,
      stdout: '',
      stderr: USAGE,
    });
  });

  it('rejects --input together with --pr', () => {
    expect(runCli(['--input', 'x.json', '--pr', '7'])).toEqual({
      exitCode: 2,
      stdout: '',
      stderr: USAGE,
    });
  });
});

const contentsCall = (path: string, sha: string) =>
  `api -H Accept: application/vnd.github.raw+json repos/o/r/contents/${path}?ref=${sha}`;
const ok = (stdout: string) => ({ exitCode: 0, stdout, stderr: '' });
const failingGh: Exec = () => ({
  exitCode: 1,
  stdout: '',
  stderr: 'HTTP 502\n',
});
const shapelessGh: Exec = () => ok('{"labels":[]}');

describe('runLive', () => {
  const BASE = 'b'.repeat(40);
  const HEAD = 'h'.repeat(40);
  const FILES_CALL =
    'api --paginate repos/o/r/pulls/7/files --jq .[] | [.filename, .previous_filename, .status] | tojson';
  const EVENTS_CALL =
    'api --paginate repos/o/r/issues/7/events --jq .[] | select((.event == "labeled" and .label.name == "maintainer-approved") or .event == "base_ref_changed") | "\\(.event) \\(.created_at)"';
  const SUITES_CALL = `api --paginate repos/o/r/commits/${HEAD}/check-suites --jq .check_suites[].created_at`;
  const SEEN = '2026-12-15T10:00:00Z\n2026-12-15T09:00:00Z\n';
  const STALE = `the maintainer-approved label predates the head commit hhhhhhh: after reviewing the latest push, run \`gh pr edit 7 --remove-label maintainer-approved\`, then add it again`;
  const BASE_STALE = `the maintainer-approved label predates the latest change of the base branch: after reviewing the pull request against its new base, run \`gh pr edit 7 --remove-label maintainer-approved\`, then add it again`;
  const NO_EVENT =
    'found no event that added the maintainer-approved label: remove it and add it again after reviewing the latest push';

  type FileEntry = [string, string | null, string];

  // Answers the gh calls the live guard makes and records them in order.
  // `contents` maps `<path>@<sha>` to the file's text at that commit.
  function fakeGh(
    pull: { changed_files: number; labels: { name: string }[] },
    files: FileEntry[],
    contents: Record<string, string> = {},
    answers: Record<string, string> = {},
  ) {
    const calls: string[] = [];
    const gh: Exec = (args) => {
      const call = args.join(' ');
      calls.push(call);
      if (call === 'api repos/o/r/pulls/7')
        return ok(
          JSON.stringify({ ...pull, base: { sha: BASE }, head: { sha: HEAD } }),
        );
      if (call === FILES_CALL)
        return ok(files.map((file) => `${JSON.stringify(file)}\n`).join(''));
      if (call in answers) return ok(answers[call] ?? '');
      for (const [key, text] of Object.entries(contents)) {
        const [path = '', sha = ''] = key.split('@');
        if (call === contentsCall(path, sha)) return ok(text);
      }
      return { exitCode: 1, stdout: '', stderr: `unexpected call: ${call}` };
    };
    return { gh, calls };
  }

  const ROOT_BASE = JSON.stringify({
    scripts: { check: 'turbo run lint typecheck test' },
    'lint-staged': { '*.md': 'prettier --write' },
    devDependencies: { turbo: '2.11.14' },
  });

  it('reads the files and labels through gh, and only reads', () => {
    const { gh, calls } = fakeGh(
      { changed_files: 2, labels: [{ name: 'coderabbit' }] },
      [
        ['docs/a.md', null, 'modified'],
        ['.husky/pre-push', '.husky/pre-commit', 'renamed'],
      ],
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 1,
      lines: [
        'control path: .husky/pre-push',
        'control path: .husky/pre-commit',
        ASK(7).trimEnd(),
      ],
      errors: [],
    });
    expect(calls.every((call) => call.startsWith('api '))).toBe(true);
    expect(
      calls.some((call) => /-X|--method|DELETE|POST|PATCH/.test(call)),
    ).toBe(false);
  });

  it('counts the old name of a moved file', () => {
    const { gh } = fakeGh({ changed_files: 1, labels: [] }, [
      ['docs/ci-notes.md', 'scripts/ci/notes.md', 'renamed'],
    ]);
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      'control path: scripts/ci/notes.md',
      ASK(7).trimEnd(),
    ]);
  });

  it('passes a pull request with no control path', () => {
    const { gh } = fakeGh({ changed_files: 1, labels: [] }, [
      ['apps/admin/src/main.tsx', null, 'modified'],
    ]);
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 0,
      lines: [NO_CONTROL.trimEnd()],
      errors: [],
    });
  });

  const labeled = (answers: Record<string, string>, path = 'bunfig.toml') =>
    fakeGh(
      { changed_files: 1, labels: [{ name: 'maintainer-approved' }] },
      [[path, null, 'modified']],
      {},
      answers,
    );

  it('passes with a label added after GitHub first saw the head commit', () => {
    const events =
      'labeled 2026-12-14T08:00:00Z\nlabeled 2026-12-15T09:30:00Z\n';
    const { gh } = labeled({ [EVENTS_CALL]: events, [SUITES_CALL]: SEEN });
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 0,
      lines: [APPROVED.trimEnd()],
      errors: [],
    });
  });

  it('passes with a label added after both the head commit and a base change', () => {
    const events =
      'base_ref_changed 2026-12-15T09:40:00Z\nlabeled 2026-12-15T09:41:00Z\n';
    const { gh } = labeled({ [EVENTS_CALL]: events, [SUITES_CALL]: SEEN });
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).exitCode).toBe(0);
  });

  it('fails a label added before the head commit or a base change, or with no labeled event', () => {
    const cases: [string, string][] = [
      ['labeled 2026-12-15T08:59:59Z\n', STALE],
      ['labeled 2026-12-15T09:00:00Z\n', STALE],
      ['', NO_EVENT],
      [
        'labeled 2026-12-15T09:30:00Z\nbase_ref_changed 2026-12-15T09:40:00Z\n',
        BASE_STALE,
      ],
      [
        'base_ref_changed 2026-12-15T09:40:00Z\nlabeled 2026-12-15T09:40:00Z\n',
        BASE_STALE,
      ],
    ];
    for (const [events, line] of cases) {
      const { gh } = labeled({ [EVENTS_CALL]: events, [SUITES_CALL]: SEEN });
      expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
        exitCode: 1,
        lines: ['control path: bunfig.toml', line, ASK(7).trimEnd()],
        errors: [],
      });
    }
  });

  it('fails with 2 when it cannot read the check suites of the head', () => {
    const { gh } = labeled({ [EVENTS_CALL]: 'labeled 2026-12-15T11:00:00Z\n' });
    const result = runLive(gh, { repo: 'o/r', pr: 7 });
    expect(result.exitCode).toBe(2);
    expect(result.errors).toEqual([
      `reading the check suites of ${HEAD} failed: unexpected call: ${SUITES_CALL}`,
    ]);
  });

  it('reads no events for a labeled pull request without a control path', () => {
    const { gh, calls } = labeled({}, 'docs/a.md');
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      NO_CONTROL.trimEnd(),
    ]);
    expect(calls).toHaveLength(2);
  });

  it('passes a package.json whose dependencies changed and nothing else', () => {
    const head = JSON.stringify({
      scripts: { check: 'turbo run lint typecheck test' },
      'lint-staged': { '*.md': 'prettier --write' },
      devDependencies: { turbo: '2.12.0' },
    });
    const { gh, calls } = fakeGh(
      { changed_files: 2, labels: [] },
      [
        ['package.json', null, 'modified'],
        ['bun.lock', null, 'modified'],
      ],
      { [`package.json@${BASE}`]: ROOT_BASE, [`package.json@${HEAD}`]: head },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 0,
      lines: [NO_CONTROL.trimEnd()],
      errors: [],
    });
    expect(calls).toContain(contentsCall('package.json', BASE));
    expect(calls).toContain(contentsCall('package.json', HEAD));
  });

  it('fails a package.json whose scripts changed', () => {
    const head = JSON.stringify({
      scripts: { check: 'turbo run typecheck test' },
      'lint-staged': { '*.md': 'prettier --write' },
      devDependencies: { turbo: '2.11.14' },
    });
    const { gh } = fakeGh(
      { changed_files: 1, labels: [] },
      [['package.json', null, 'modified']],
      { [`package.json@${BASE}`]: ROOT_BASE, [`package.json@${HEAD}`]: head },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 1,
      lines: [MANIFEST('package.json'), ASK(7).trimEnd()],
      errors: [],
    });
  });

  it('fails a workspace package.json whose lint-staged changed', () => {
    const path = 'apps/admin/package.json';
    const before = JSON.stringify({ 'lint-staged': { '*.ts': 'oxlint' } });
    const after = JSON.stringify({ 'lint-staged': { '*.ts': 'true' } });
    const { gh } = fakeGh(
      { changed_files: 1, labels: [] },
      [[path, null, 'modified']],
      { [`${path}@${BASE}`]: before, [`${path}@${HEAD}`]: after },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      MANIFEST(path, 'lint-staged'),
      ASK(7).trimEnd(),
    ]);
  });

  it('fails a package.json whose trustedDependencies changed, naming the field', () => {
    const after = JSON.stringify({
      ...JSON.parse(ROOT_BASE),
      trustedDependencies: ['esbuild'],
    });
    const { gh } = fakeGh(
      { changed_files: 1, labels: [] },
      [['package.json', null, 'modified']],
      { [`package.json@${BASE}`]: ROOT_BASE, [`package.json@${HEAD}`]: after },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 1,
      lines: [
        MANIFEST('package.json', 'trustedDependencies'),
        ASK(7).trimEnd(),
      ],
      errors: [],
    });
  });

  it('fails a package.json it cannot read as a JSON object, saying so', () => {
    const { gh } = fakeGh(
      { changed_files: 1, labels: [] },
      [['package.json', null, 'modified']],
      { [`package.json@${BASE}`]: ROOT_BASE, [`package.json@${HEAD}`]: '[]' },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      'control path: package.json (not a JSON object)',
      ASK(7).trimEnd(),
    ]);
  });

  it('reads an added package.json only at the head and a deleted one only at the base', () => {
    const added = 'packages/pricing/package.json';
    const deleted = 'packages/old/package.json';
    const { gh, calls } = fakeGh(
      { changed_files: 2, labels: [] },
      [
        [added, null, 'added'],
        [deleted, null, 'removed'],
      ],
      {
        [`${added}@${HEAD}`]: JSON.stringify({ scripts: { test: 'bun test' } }),
        [`${deleted}@${BASE}`]: JSON.stringify({ name: 'old' }),
      },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      MANIFEST(added),
      ASK(7).trimEnd(),
    ]);
    expect(calls).not.toContain(contentsCall(added, BASE));
    expect(calls).not.toContain(contentsCall(deleted, HEAD));
  });

  it('compares a moved package.json from its old name', () => {
    const { gh } = fakeGh(
      { changed_files: 1, labels: [] },
      [['packages/b/package.json', 'packages/a/package.json', 'renamed']],
      {
        [`packages/a/package.json@${BASE}`]: JSON.stringify({
          scripts: { test: 'bun test' },
        }),
        [`packages/b/package.json@${HEAD}`]: JSON.stringify({
          scripts: { test: 'bun test' },
          version: '2.0.0',
        }),
      },
    );
    expect(runLive(gh, { repo: 'o/r', pr: 7 }).lines).toEqual([
      NO_CONTROL.trimEnd(),
    ]);
  });

  it('fails with 2 when it cannot read a package.json', () => {
    const { gh } = fakeGh({ changed_files: 1, labels: [] }, [
      ['package.json', null, 'modified'],
    ]);
    const result = runLive(gh, { repo: 'o/r', pr: 7 });
    expect(result.exitCode).toBe(2);
    expect(result.lines).toEqual([]);
    expect(result.errors).toEqual([
      `reading package.json at ${BASE} failed: unexpected call: ${contentsCall('package.json', BASE)}`,
    ]);
  });

  it('fails with 2 when the API lists fewer files than the pull request changes', () => {
    const { gh } = fakeGh({ changed_files: 3001, labels: [] }, [
      ['docs/a.md', null, 'modified'],
    ]);
    expect(runLive(gh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 2,
      lines: [],
      errors: [
        'the API listed 1 of the 3001 files the pull request changes; a maintainer checks it by hand',
      ],
    });
  });

  it('fails with 2 when gh fails', () => {
    expect(runLive(failingGh, { repo: 'o/r', pr: 7 })).toEqual({
      exitCode: 2,
      lines: [],
      errors: ['reading the pull request failed: HTTP 502'],
    });
  });

  it('fails with 2 when the pull request has an unexpected shape', () => {
    const result = runLive(shapelessGh, { repo: 'o/r', pr: 7 });
    expect(result.exitCode).toBe(2);
    expect(result.errors).toEqual([
      'reading the pull request failed: unexpected response',
    ]);
  });
});

const BASE_REF = '${{ github.event.pull_request.base.sha }}';

type Step = { uses?: unknown; with?: unknown };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// GitHub resolves action names and input names without regard to case.
const withOf = (step: Step): Record<string, unknown> =>
  isObject(step.with)
    ? Object.fromEntries(
        Object.entries(step.with).map(([key, value]) => [
          key.toLowerCase(),
          value,
        ]),
      )
    : {};
const isCheckout = (step: Step) =>
  typeof step.uses === 'string' &&
  step.uses.toLowerCase().split('@')[0] === 'actions/checkout';

// Every step of every job of a parsed workflow.
function workflowSteps(workflow: string): Step[] {
  const parsed: unknown = Bun.YAML.parse(workflow);
  if (!isObject(parsed) || !isObject(parsed.jobs)) return [];
  return Object.values(parsed.jobs).flatMap((job) =>
    isObject(job) && Array.isArray(job.steps)
      ? job.steps.filter((step): step is Step => isObject(step))
      : [],
  );
}

// Whether a workflow checks out only the base commit, read from its parsed
// YAML so quoting and flow style cannot hide a step: exactly one step uses
// actions/checkout, with `ref` equal to the base commit and no persisted
// credentials, no other step passes a `ref`, and the text never names the
// head or the merge commit.
function checksOutOnlyTheBase(workflow: string): boolean {
  const steps = workflowSteps(workflow);
  const checkouts = steps.filter(isCheckout);
  const [checkout] = checkouts;
  return (
    checkouts.length === 1 &&
    checkout !== undefined &&
    withOf(checkout).ref === BASE_REF &&
    withOf(checkout)['persist-credentials'] === false &&
    steps.every(
      (step) => step === checkout || !Object.hasOwn(withOf(step), 'ref'),
    ) &&
    !/pull_request\.head|head_ref|merge_commit_sha|refs\/pull\/|\bpull\/[^/\n]+\/(head|merge)\b|pr\s+checkout/i.test(
      workflow,
    )
  );
}

describe('the controls-guard workflow', () => {
  const workflow = readFileSync(
    join(REPO_ROOT, '.github', 'workflows', 'controls-guard.yml'),
    'utf8',
  );
  const extraCheckout = (ref: string) =>
    workflow.replace(
      '      # The script imports nothing',
      `      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n          ref: ${ref}\n      # The script imports nothing`,
    );

  const fetch = (ref: string) =>
    workflow.replace(
      '      # The script imports nothing',
      `      - run: git fetch origin ${ref}\n      # The script imports nothing`,
    );

  it('checks out the base commit in one actions/checkout step with one ref', () => {
    expect(checksOutOnlyTheBase(workflow)).toBe(true);
    // The same step, quoted and in flow style, reads the same.
    const flow = workflow.replace(
      '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n          ref: ${{ github.event.pull_request.base.sha }}\n          sparse-checkout: scripts/ci',
      `      - uses: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1' # v7.0.1\n        with: { persist-credentials: false, ref: "${BASE_REF}", sparse-checkout: scripts/ci }`,
    );
    expect(flow).not.toBe(workflow);
    expect(checksOutOnlyTheBase(flow)).toBe(true);
  });

  it('rejects a case variant of the checkout action or its ref input, and gh pr checkout', () => {
    // GitHub resolves action names and input names without regard to case.
    const caseVariant = workflow.replace(
      '      # The script imports nothing',
      "      - uses: Actions/Checkout@3d3c42e5aac5ba805825da76410c181273ba90b1\n        with:\n          Ref: ${{ format('refs/{0}/{1}/merge', 'pull', github.event.pull_request.number) }}\n      # The script imports nothing",
    );
    const prCheckout = workflow.replace(
      '      # The script imports nothing',
      '      - run: gh pr checkout ${{ github.event.pull_request.number }}\n      # The script imports nothing',
    );
    // A different action whose name starts with actions/checkout.
    const otherAction = workflow.replace(
      'uses: actions/checkout@',
      'uses: actions/checkout-other@',
    );
    for (const variant of [caseVariant, prCheckout, otherAction]) {
      expect(variant).not.toBe(workflow);
      expect(checksOutOnlyTheBase(variant)).toBe(false);
    }
  });

  it('rejects a fetch of a pull request ref written without refs/', () => {
    const variants = [
      fetch('pull/${{ github.event.pull_request.number }}/head'),
      fetch('pull/${{ github.event.pull_request.number }}/merge'),
      fetch('PULL/1/HEAD'),
    ];
    for (const variant of variants) {
      expect(variant).not.toBe(workflow);
      expect(checksOutOnlyTheBase(variant)).toBe(false);
    }
  });

  it('rejects a merge ref or merge_commit_sha, in the checkout step or in a second one', () => {
    const merge = 'refs/pull/1/merge';
    const mergeSha = '${{ github.event.pull_request.merge_commit_sha }}';
    const variants = [
      workflow.replace(`ref: ${BASE_REF}`, `ref: ${merge}`),
      workflow.replace(`ref: ${BASE_REF}`, `ref: ${mergeSha}`),
      extraCheckout(merge),
      extraCheckout(mergeSha),
    ];
    for (const variant of variants) {
      expect(variant).not.toBe(workflow);
      expect(checksOutOnlyTheBase(variant)).toBe(false);
    }
  });

  it('rejects a second checkout with a quoted uses, or a ref in a flow-style with', () => {
    const variants = [
      // A second checkout whose `uses` value is quoted.
      workflow.replace(
        '      # The script imports nothing',
        '      - uses: "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" # v7.0.1\n        with:\n          persist-credentials: false\n      # The script imports nothing',
      ),
      // Another step given a `ref` in a flow-style mapping.
      workflow.replace(
        '        with:\n          bun-version-file: package.json',
        '        with: { bun-version-file: package.json, ref: "${{ github.sha }}" }',
      ),
      // The checkout step written in flow style, persisting credentials.
      workflow.replace(
        '        with:\n          persist-credentials: false\n          ref: ${{ github.event.pull_request.base.sha }}\n          sparse-checkout: scripts/ci',
        `        with: { persist-credentials: true, ref: "${BASE_REF}", sparse-checkout: scripts/ci }`,
      ),
    ];
    for (const variant of variants) {
      expect(variant).not.toBe(workflow);
      expect(checksOutOnlyTheBase(variant)).toBe(false);
    }
  });

  it('runs the base branch copy of the workflow, so a pull request cannot edit its own check', () => {
    expect(workflow).toMatch(/^ {2}pull_request_target:$/m);
    expect(workflow).not.toMatch(/^ {2}pull_request:$/m);
  });

  it('checks out only the base commit, never the pull request head, without credentials', () => {
    expect(workflow).toContain(
      'ref: ${{ github.event.pull_request.base.sha }}',
    );
    expect(workflow).toContain('persist-credentials: false');
    expect(workflow).not.toMatch(/pull_request\.head\.(sha|ref)/);
    expect(workflow).not.toContain('github.head_ref');
  });

  it("pins Bun to the version in the base branch's package.json", () => {
    expect(workflow).toMatch(/^\s+bun-version-file: package\.json$/m);
  });
});
