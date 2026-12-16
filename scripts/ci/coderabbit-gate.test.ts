import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  decideGate,
  isCriticalPath,
  reviewExcludes,
  runLive,
  type CheckRun,
  type Exec,
  type GateState,
} from './coderabbit-gate';

// The live cases run real git commands, slow on a loaded Windows machine.
setDefaultTimeout(30_000);

const SCRIPT = join(import.meta.dir, 'coderabbit-gate.ts');
const scratch = mkdtempSync(join(tmpdir(), 'coderabbit-gate-'));
let repoCount = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const HEAD = 'b'.repeat(40);
const OLDER = 'a'.repeat(40);
const PR = 7;

const NOT_CRITICAL = 'not a critical pull request: no CodeRabbit review needed';
const NOTHING_TO_REVIEW =
  'every change is in .coderabbit.yaml path_filters: nothing for CodeRabbit to review';
const WAITING = (sha: string) =>
  `waiting for a CodeRabbit review of ${sha}; CodeRabbit reviews only on request: comment \`@coderabbitai review\` once`;
const ROUND = (round: number) =>
  `CodeRabbit review round ${round} of 2: minor findings after round 2 go to an issue`;
const IN_PROGRESS = (sha: string) =>
  `a CodeRabbit review of ${sha} is in progress; this check re-runs when it finishes`;

// A CodeRabbit check run as `commits/<sha>/check-runs` returns it.
function run(sha: string, overrides: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 1,
    name: 'CodeRabbit',
    head_sha: sha,
    status: 'completed',
    conclusion: 'success',
    started_at: '2026-12-13T10:00:00Z',
    app: { slug: 'coderabbitai' },
    output: {
      title: 'Review completed',
      summary: `Result: Success - Review completed\n\n[Review details](https://app.coderabbit.ai/github/ydafy/cotizador/pull/${PR}?utm_source=github)`,
    },
    ...overrides,
  };
}

function state(overrides: Partial<GateState> = {}): GateState {
  return {
    pr: PR,
    headSha: HEAD,
    files: ['supabase/schemas/10_quotes.sql'],
    checkRuns: [],
    diffIds: { [HEAD]: 'head-id' },
    ...overrides,
  };
}

describe('isCriticalPath', () => {
  test.each([
    'supabase/migrations/20261215000000_quotes.sql',
    'packages/pricing/src/price.ts',
    'apps/admin/src/features/auth/login.tsx',
    'apps/mobile/src/shared/auth/session.ts',
    '.github/workflows/ci.yml',
  ])('%s is critical', (path) => {
    expect(isCriticalPath(path)).toBe(true);
  });

  test.each([
    'apps/mobile/src/features/quotes/screens/quote-list.tsx',
    'apps/admin/src/features/author/author.tsx',
    'docs/conventions.md',
    'scripts/dev/database-types.ts',
    'packages/db-types/src/database.types.ts',
    'bun.lock',
    'design/brand-palette/01.html',
    '.github/ISSUE_TEMPLATE/finding.yml',
    'scripts/ci/check-commit-msg.ts',
    '.coderabbit.yaml',
    'AGENTS.md',
    'apps/mobile/AGENTS.md',
  ])('%s is not critical', (path) => {
    expect(isCriticalPath(path)).toBe(false);
  });
});

describe('decideGate', () => {
  test('passes a pull request that touches no critical path at once', () => {
    expect(
      decideGate(state({ files: ['apps/mobile/src/app/index.tsx'] })),
    ).toEqual({ exitCode: 0, lines: [NOT_CRITICAL] });
  });

  test('waits for a review of a critical pull request without one', () => {
    expect(decideGate(state())).toEqual({
      exitCode: 1,
      lines: [WAITING(HEAD)],
    });
  });

  test('passes once a completed review covers the head', () => {
    expect(decideGate(state({ checkRuns: [run(HEAD)] }))).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${HEAD}`],
    });
  });

  test('passes when every change is in the excluded paths', () => {
    expect(decideGate(state({ diffIds: { [HEAD]: '' } }))).toEqual({
      exitCode: 0,
      lines: [NOTHING_TO_REVIEW],
    });
  });

  test('waits while the review of the head is in progress', () => {
    const running = run(HEAD, { status: 'in_progress', conclusion: null });
    expect(decideGate(state({ checkRuns: [running] }))).toEqual({
      exitCode: 1,
      lines: [
        IN_PROGRESS(HEAD),
        `latest CodeRabbit run on ${HEAD}: in_progress (Review completed)`,
      ],
    });
  });

  test('waits when the review was rate limited or skipped', () => {
    const limited = run(HEAD, {
      conclusion: 'neutral',
      output: { title: 'Rate limited', summary: 'Result: Rate limited' },
    });
    expect(decideGate(state({ checkRuns: [limited] }))).toEqual({
      exitCode: 1,
      lines: [
        WAITING(HEAD),
        `latest CodeRabbit run on ${HEAD}: neutral (Rate limited)`,
      ],
    });
  });

  test('ignores a successful run of another app or another check name', () => {
    const other = run(HEAD, { app: { slug: 'github-actions' } });
    const renamed = run(HEAD, { name: 'CodeRabbit summary' });
    expect(decideGate(state({ checkRuns: [other, renamed] })).exitCode).toBe(1);
  });

  test('ignores a review that links another pull request', () => {
    const other = run(HEAD, {
      output: {
        title: 'Review completed',
        summary:
          'Result: Success - Review completed\n\n[Review details](https://app.coderabbit.ai/github/ydafy/cotizador/pull/70?utm_source=github)',
      },
    });
    expect(decideGate(state({ checkRuns: [other] }))).toEqual({
      exitCode: 1,
      lines: [
        `CodeRabbit's review on ${HEAD} does not link this pull request`,
        WAITING(HEAD),
        `latest CodeRabbit run on ${HEAD}: success (Review completed)`,
      ],
    });
  });

  test('passes on a review of an older commit with the same changes', () => {
    expect(
      decideGate(
        state({
          checkRuns: [run(OLDER)],
          diffIds: { [HEAD]: 'same', [OLDER]: 'same' },
        }),
      ),
    ).toEqual({
      exitCode: 0,
      lines: [
        `CodeRabbit reviewed ${OLDER}, and the pull request's changes are the same at ${HEAD}`,
      ],
    });
  });

  test('waits when the reviewed older commit has other changes', () => {
    expect(
      decideGate(
        state({
          checkRuns: [run(OLDER)],
          diffIds: { [HEAD]: 'new', [OLDER]: 'old' },
        }),
      ),
    ).toEqual({ exitCode: 1, lines: [WAITING(HEAD)] });
  });

  test('ignores a review that started before the base branch changed', () => {
    const changed = '2026-12-13T11:00:00Z';
    expect(
      decideGate(state({ checkRuns: [run(HEAD)], baseChangedAt: changed })),
    ).toEqual({
      exitCode: 1,
      lines: [
        `CodeRabbit reviewed ${HEAD} before the pull request's base changed at ${changed}`,
        WAITING(HEAD),
        `latest CodeRabbit run on ${HEAD}: success (Review completed)`,
      ],
    });
    const after = run(HEAD, { started_at: '2026-12-13T12:00:00Z' });
    expect(
      decideGate(state({ checkRuns: [after], baseChangedAt: changed }))
        .exitCode,
    ).toBe(0);
  });

  test('prints the review round past the cap of 2 and still passes', () => {
    const reviews = [run(HEAD, { id: 3 }), run(OLDER, { id: 2 }), run(OLDER)];
    expect(decideGate(state({ checkRuns: reviews }))).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${HEAD}`, ROUND(3)],
    });
  });

  test('prints the review round past the cap of 2 and still only waits', () => {
    const reviews = [run(OLDER, { id: 3 }), run(OLDER, { id: 2 }), run(OLDER)];
    expect(
      decideGate(
        state({
          checkRuns: reviews,
          diffIds: { [HEAD]: 'new', [OLDER]: 'old' },
        }),
      ),
    ).toEqual({ exitCode: 1, lines: [WAITING(HEAD), ROUND(3)] });
  });

  test('prints no round line up to round 2, and counts only completed reviews of this pull request', () => {
    const other = run(OLDER, {
      id: 4,
      output: {
        title: 'Review completed',
        summary:
          'Result: Success - Review completed\n\n[Review details](https://app.coderabbit.ai/github/ydafy/cotizador/pull/70?utm_source=github)',
      },
    });
    const limited = run(OLDER, {
      id: 3,
      conclusion: 'neutral',
      output: { title: 'Rate limited', summary: 'Result: Rate limited' },
    });
    const reviews = [run(HEAD, { id: 2 }), other, limited, run(OLDER)];
    expect(decideGate(state({ checkRuns: reviews }))).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${HEAD}`],
    });
  });
});

describe('reviewExcludes', () => {
  test('reads the negated path_filters entries', () => {
    const config = [
      'reviews:',
      '  path_filters:',
      "    - '!bun.lock'",
      "    - 'src/**'",
      "    - '!design/**'",
    ].join('\n');
    expect(reviewExcludes(config)).toEqual(['bun.lock', 'design/**']);
  });

  test('reads nothing from a config without path_filters', () => {
    expect(reviewExcludes('language: en-US\n')).toEqual([]);
  });
});

// Git without the variables a hook exports, so it uses the scratch repository.
const GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);

function git(cwd: string, args: string[]): string {
  const result = Bun.spawnSync(
    [
      'git',
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.autocrlf=false',
      ...args,
    ],
    { cwd, env: GIT_ENV, stdout: 'pipe', stderr: 'pipe' },
  );
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(' ')}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

function commit(cwd: string, files: Record<string, string>): string {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(cwd, file, '..'), { recursive: true });
    writeFileSync(join(cwd, file), content);
  }
  git(cwd, ['add', '--all']);
  git(cwd, ['commit', '--quiet', '-m', 'chore: commit']);
  return git(cwd, ['rev-parse', 'HEAD']);
}

const BASE_CONFIG = "reviews:\n  path_filters:\n    - '!bun.lock'\n";

// A repository whose `main` holds the base config and whose branch `pr`
// starts from it.
function repo(): string {
  const cwd = join(scratch, `repo-${repoCount++}`);
  mkdirSync(cwd);
  git(cwd, ['init', '--quiet', '--initial-branch=main']);
  commit(cwd, { '.coderabbit.yaml': BASE_CONFIG, 'bun.lock': 'v1\n' });
  git(cwd, ['checkout', '--quiet', '-b', 'pr']);
  return cwd;
}

// A fake `gh` that answers the API paths the gate reads and records them.
function fakeGh(opts: {
  runs?: Record<string, CheckRun[]>;
  commits?: string[];
  baseChangedAt?: string;
  fail?: string;
}): Exec & { calls: string[][] } {
  const calls: string[][] = [];
  const gh = (args: string[]) => {
    calls.push(args);
    const path = args.find((arg) => arg.startsWith('repos/')) ?? args[1] ?? '';
    if (opts.fail && path.includes(opts.fail))
      return { exitCode: 1, stdout: '', stderr: 'HTTP 502: Bad Gateway' };
    const checkRuns =
      /^repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]+)\/check-runs/.exec(path);
    if (checkRuns)
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          check_runs: opts.runs?.[checkRuns[1] ?? ''] ?? [],
        }),
        stderr: '',
      };
    if (path.endsWith(`/pulls/${PR}/commits`))
      return {
        exitCode: 0,
        stdout: (opts.commits ?? []).join('\n'),
        stderr: '',
      };
    if (args[1] === 'graphql')
      return { exitCode: 0, stdout: opts.baseChangedAt ?? '', stderr: '' };
    return {
      exitCode: 1,
      stdout: '',
      stderr: `unexpected gh ${args.join(' ')}`,
    };
  };
  return Object.assign(gh, { calls });
}

const live = (cwd: string, gh: Exec, head: string) =>
  runLive(gh, cwd, { repo: 'ydafy/cotizador', pr: PR, head, base: 'main' });

describe('runLive', () => {
  test('passes a pull request without critical paths and calls no API', () => {
    const cwd = repo();
    const head = commit(cwd, { 'apps/mobile/src/app/index.tsx': 'x\n' });
    const gh = fakeGh({});
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [NOT_CRITICAL],
      errors: [],
    });
    expect(gh.calls).toEqual([]);
  });

  test('passes a critical pull request whose head has a completed review', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const gh = fakeGh({ runs: { [head]: [run(head)] } });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${head}`],
      errors: [],
    });
  });

  test('waits for a review of a critical pull request without one', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const gh = fakeGh({ commits: [head] });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('keeps a review when a later commit changes only excluded paths', () => {
    const cwd = repo();
    const reviewed = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const head = commit(cwd, { 'bun.lock': 'v2\n' });
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [
        `CodeRabbit reviewed ${reviewed}, and the pull request's changes are the same at ${head}`,
      ],
      errors: [],
    });
  });

  test('waits when a later commit changes a reviewed critical path', () => {
    const cwd = repo();
    const reviewed = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('waits when a later commit makes the same edit at another place', () => {
    const cwd = repo();
    git(cwd, ['checkout', '--quiet', 'main']);
    commit(cwd, { 'supabase/schemas/10_quotes.sql': 'x\nm\nx\n' });
    git(cwd, ['checkout', '--quiet', 'pr']);
    git(cwd, ['merge', '--quiet', '--no-edit', 'main']);
    const reviewed = commit(cwd, {
      'supabase/schemas/10_quotes.sql': 'y\nm\nx\n',
    });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'x\nm\ny\n' });
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('waits when a later commit changes a binary file at a non-ASCII path', () => {
    const cwd = repo();
    const reviewed = commit(cwd, { 'supabase/señal.bin': 'a\0b\n' });
    const head = commit(cwd, { 'supabase/señal.bin': 'a\0c\n' });
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('waits for a review of a change without lines, such as an empty file', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/20_empty.sql': '' });
    const gh = fakeGh({ commits: [head] });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('waits for a review of a change to the mode of a file only', () => {
    const cwd = repo();
    git(cwd, ['checkout', '--quiet', 'main']);
    commit(cwd, { 'supabase/scripts/run.sh': 'echo\n' });
    git(cwd, ['checkout', '--quiet', 'pr']);
    git(cwd, ['merge', '--quiet', '--no-edit', 'main']);
    git(cwd, ['update-index', '--chmod=+x', 'supabase/scripts/run.sh']);
    git(cwd, ['commit', '--quiet', '-m', 'chore: make it executable']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const gh = fakeGh({ commits: [head] });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('keeps a review when the base is merged and touched other files', () => {
    const cwd = repo();
    const reviewed = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    git(cwd, ['checkout', '--quiet', 'main']);
    commit(cwd, { 'docs/notes.md': 'n\n' });
    git(cwd, ['checkout', '--quiet', 'pr']);
    git(cwd, ['merge', '--quiet', '--no-edit', 'main']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [
        `CodeRabbit reviewed ${reviewed}, and the pull request's changes are the same at ${head}`,
      ],
      errors: [],
    });
  });

  test('waits when the merged base changed a file the pull request changes', () => {
    const cwd = repo();
    git(cwd, ['checkout', '--quiet', 'main']);
    commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\nm\nm\nm\nz\n' });
    git(cwd, ['checkout', '--quiet', 'pr']);
    git(cwd, ['merge', '--quiet', '--no-edit', 'main']);
    const reviewed = commit(cwd, {
      'supabase/schemas/10_quotes.sql': 'b\nm\nm\nm\nz\n',
    });
    git(cwd, ['checkout', '--quiet', 'main']);
    commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\nm\nm\nm\ny\n' });
    git(cwd, ['checkout', '--quiet', 'pr']);
    git(cwd, ['merge', '--quiet', '--no-edit', 'main']);
    const head = git(cwd, ['rev-parse', 'HEAD']);
    const gh = fakeGh({
      runs: { [reviewed]: [run(reviewed)] },
      commits: [reviewed, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('reads the exclusions of the base, never of the pull request', () => {
    const cwd = repo();
    const head = commit(cwd, {
      '.coderabbit.yaml': `${BASE_CONFIG}    - '!supabase/**'\n    - '!.coderabbit.yaml'\n`,
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const gh = fakeGh({ commits: [head] });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 1,
      lines: [WAITING(head)],
      errors: [],
    });
  });

  test('ignores a review that started before the base changed', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const changed = '2026-12-13T11:00:00Z';
    const gh = fakeGh({
      runs: { [head]: [run(head)] },
      commits: [head],
      baseChangedAt: changed,
    });
    expect(live(cwd, gh, head).exitCode).toBe(1);
  });

  test('counts the review rounds of every commit, even when the head is reviewed', () => {
    const cwd = repo();
    const first = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const second = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'c\n' });
    const gh = fakeGh({
      runs: {
        [first]: [run(first, { id: 1 })],
        [second]: [run(second, { id: 2 })],
        [head]: [run(head, { id: 3 })],
      },
      commits: [first, second, head],
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${head}`, ROUND(3)],
      errors: [],
    });
  });

  test('keeps the review of the head when the round history of an older commit cannot be read', () => {
    const cwd = repo();
    const first = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const gh = fakeGh({
      runs: { [head]: [run(head)] },
      commits: [first, head],
      fail: first,
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${head}`],
      errors: [
        `could not count the CodeRabbit review rounds: reading check runs of ${first} failed: HTTP 502: Bad Gateway`,
      ],
    });
  });

  test('prints a partial round count as a lower bound when an older commit cannot be read', () => {
    const cwd = repo();
    const zero = commit(cwd, { 'supabase/schemas/10_quotes.sql': '0\n' });
    const first = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const second = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'c\n' });
    const gh = fakeGh({
      runs: {
        [first]: [run(first, { id: 1 })],
        [second]: [run(second, { id: 2 })],
        [head]: [run(head, { id: 3 })],
      },
      commits: [zero, first, second, head],
      fail: zero,
    });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [
        `CodeRabbit reviewed ${head}`,
        'CodeRabbit review round 3 or later of 2: minor findings after round 2 go to an issue',
      ],
      errors: [
        `could not count the CodeRabbit review rounds: reading check runs of ${zero} failed: HTTP 502: Bad Gateway`,
      ],
    });
  });

  test('reports an incomplete round count when GitHub lists only the first 250 commits', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const commits = Array.from({ length: 250 }, (_, i) =>
      i.toString(16).padStart(40, 'c'),
    );
    const gh = fakeGh({ runs: { [head]: [run(head)] }, commits });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 0,
      lines: [`CodeRabbit reviewed ${head}`],
      errors: [
        'could not count the CodeRabbit review rounds: GitHub lists at most 250 commits of a pull request, and it listed 250',
      ],
    });
  });

  test('fails with 2 when GitHub lists 250 commits and no review covers the head', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const commits = Array.from({ length: 250 }, (_, i) =>
      i.toString(16).padStart(40, 'c'),
    );
    const gh = fakeGh({ commits });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 2,
      lines: [],
      errors: [
        'GitHub lists at most 250 commits of a pull request, and it listed 250',
      ],
    });
  });

  test('fails with 2 when an older commit cannot be read and no review covers the head', () => {
    const cwd = repo();
    const first = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const gh = fakeGh({ commits: [first, head], fail: first });
    expect(live(cwd, gh, head)).toEqual({
      exitCode: 2,
      lines: [],
      errors: [`reading check runs of ${first} failed: HTTP 502: Bad Gateway`],
    });
  });

  test('fails with 2 when the API fails', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const gh = fakeGh({ fail: 'check-runs' });
    const result = live(cwd, gh, head);
    expect(result.exitCode).toBe(2);
    expect(result.lines).toEqual([]);
    expect(result.errors).toEqual([
      `reading check runs of ${head} failed: HTTP 502: Bad Gateway`,
    ]);
  });
});

describe('command line', () => {
  test('exits 2 with the usage when an argument is missing', () => {
    const result = Bun.spawnSync([process.execPath, SCRIPT, '--pr', '7'], {
      env: GIT_ENV,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(result.exitCode).toBe(2);
    expect(result.stdout.toString()).toBe('');
    expect(result.stderr.toString()).toBe(
      'usage: bun scripts/ci/coderabbit-gate.ts --pr <number> --head <sha> --base <ref>\n',
    );
  });
});
