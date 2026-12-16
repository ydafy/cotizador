import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { diffIdAt, reviewExcludesAt } from '../ci/coderabbit-gate';
import { main, type CliResult, type Deps } from './review-local';

// Each case builds a scratch repository (a base commit as origin/main, then
// branch commits) and drives main() with a fake CodeRabbit CLI, so no test
// calls the real service. Git is slow on a loaded Windows machine.
setDefaultTimeout(30_000);

const SCRIPT = join(import.meta.dir, 'review-local.ts');
const scratch = mkdtempSync(join(tmpdir(), 'review-local-'));
let repoCount = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const CLI_ARGS = ['review', '--agent', '--committed', '--base', 'origin/main'];
const FIRST_ROUND =
  'review-local: full review (round 1): no stamp from an earlier commit of this branch';
const BYPASS = [
  'If `coderabbit doctor` fails or the CLI quota is spent (`coderabbit usage --agent`), push with:',
  '  CODERABBIT_CLI_SKIP="<reason>" git push',
];
const STALE_BASE =
  'The paths come from a comparison with origin/main; if it is behind, run `git fetch origin main` and push again.';
const CAP = (round: number) => [
  `review-local: CLI round ${round} of this branch is past the cap of 2 rounds (docs/reviews.md); fix only critical or major findings, file the others as an issue, then push with:`,
  `  CODERABBIT_CLI_SKIP="CLI round cap: round ${round}: <what the fix changes>" git push`,
];
const SKIPPED =
  "review-local: the CodeRabbit CLI would skip changed paths that the stamp would cover, because the branch's .coderabbit.yaml filters them out (CodeRabbit matches filters without case):";
const SKIPPED_FIX =
  "Move the filter change to its own pull request or fix the path's case, or push without a CLI review:";
const HELP = [
  'usage: bun run review:local          review the committed branch against origin/main with the CodeRabbit CLI and stamp its diff',
  '       bun scripts/dev/review-local.ts --pre-push   check the refs Git pushes (stdin); run by .husky/pre-push',
  'CODERABBIT_CLI_SKIP="<reason>" skips the pre-push check and prints the reason. See docs/reviews.md.',
];

// Git without the variables a hook exports, so it uses the scratch repository.
const GIT_ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);

function git(cwd: string, ...args: string[]): string {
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
  git(cwd, 'add', '--all');
  git(cwd, 'commit', '--quiet', '-m', 'chore: commit');
  return git(cwd, 'rev-parse', 'HEAD');
}

// A repository whose origin/main is one base commit with the CodeRabbit
// exclusions; the branch `feature` starts there.
function repo(): string {
  const cwd = join(scratch, `repo-${repoCount++}`);
  mkdirSync(cwd);
  git(cwd, 'init', '--quiet', '--initial-branch=main');
  const base = commit(cwd, {
    '.coderabbit.yaml': "reviews:\n  path_filters:\n    - '!bun.lock'\n",
    'README.md': 'base\n',
  });
  git(cwd, 'update-ref', 'refs/remotes/origin/main', base);
  git(cwd, 'checkout', '--quiet', '-b', 'feature');
  return cwd;
}

function fingerprint(cwd: string, sha = git(cwd, 'rev-parse', 'HEAD')) {
  return diffIdAt(
    cwd,
    'origin/main',
    sha,
    reviewExcludesAt(cwd, 'origin/main'),
  );
}

const stampDir = (cwd: string) => join(cwd, '.git', 'coderabbit-cli');
const stamps = (cwd: string) =>
  existsSync(stampDir(cwd)) ? readdirSync(stampDir(cwd)).toSorted() : [];
const readStamp = (cwd: string, fp: string): unknown =>
  JSON.parse(readFileSync(join(stampDir(cwd), `${fp}.json`), 'utf8'));

// A stamp as review:local writes it, filed under its fingerprint.
function writeStamp(cwd: string, fp: string, stamp: object) {
  mkdirSync(stampDir(cwd), { recursive: true });
  writeFileSync(
    join(stampDir(cwd), `${fp}.json`),
    JSON.stringify({ fingerprint: fp, ...stamp }),
  );
}

const NOW = new Date('2026-12-14T10:00:00.000Z');

// The CLI's --agent output: JSON events among plain text lines.
function cliOutput(...events: object[]): string {
  return [
    'Tip: run coderabbit doctor',
    ...events.map((e) => JSON.stringify(e)),
  ].join('\n');
}
const COMPLETE = { type: 'complete', status: 'review_completed' };
const completeCli =
  (...findings: object[]) =>
  (): CliResult => ({
    exitCode: 0,
    stdout: cliOutput(...findings, COMPLETE),
    stderr: '',
  });

function run(
  cwd: string,
  argv: string[],
  opts: {
    cli?: (args: string[]) => CliResult;
    stdin?: string;
    env?: Record<string, string | undefined>;
  } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const calls: { args: string[]; cwd: string }[] = [];
  const deps: Deps = {
    cwd,
    runCli: (args, at) => {
      calls.push({ args, cwd: at });
      if (!opts.cli) throw new Error('unexpected CLI call');
      return opts.cli(args);
    },
    stdin: () => opts.stdin ?? '',
    env: opts.env ?? {},
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    now: () => NOW,
  };
  const code = main(argv, deps);
  return { code, out, err, calls };
}

const ZERO = '0'.repeat(40);
const pushLine = (sha: string, branch = 'feature') =>
  `refs/heads/${branch} ${sha} refs/heads/${branch} ${ZERO}\n`;

describe('review:local', () => {
  test('--help prints the usage and runs nothing', () => {
    const result = run(scratch, ['--help']);
    expect(result).toEqual({ code: 0, out: HELP, err: [], calls: [] });
  });

  test('an unknown argument exits 2 with the usage', () => {
    const result = run(scratch, ['--full']);
    expect(result).toEqual({ code: 2, out: [], err: HELP, calls: [] });
  });

  test('refuses uncommitted tracked changes without calling the CLI', () => {
    const cwd = repo();
    commit(cwd, { 'notes/a.txt': 'one\n' });
    writeFileSync(join(cwd, 'notes/a.txt'), 'two\n');
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        'review-local: tracked files have uncommitted changes; commit them first, because the stamp must match the committed diff',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('has nothing to review without changes against origin/main', () => {
    const cwd = repo();
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: ['review-local: no changes against origin/main: nothing to review'],
      err: [],
      calls: [],
    });
  });

  test('a completed review writes the stamp and the full text of each finding', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const fp = fingerprint(cwd);
    const findings = [
      {
        type: 'finding',
        severity: 'major',
        fileName: 'supabase/schemas/10_quotes.sql',
        startLine: 1,
        endLine: 3,
        title: 'Missing RLS policy',
        comment: 'The table has no policy.\n\nAdd one per role.',
      },
      {
        type: 'finding',
        severity: 'minor',
        fileName: 'supabase/schemas/10_quotes.sql',
        startLine: 4,
        title: 'Name',
      },
    ];
    const result = run(cwd, [], { cli: completeCli(...findings) });

    const details = join(stampDir(cwd), `${fp}.findings.md`);
    expect(result).toEqual({
      code: 0,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        '[major] supabase/schemas/10_quotes.sql:1-3 Missing RLS policy',
        '[minor] supabase/schemas/10_quotes.sql:4 Name',
        'review-local: 2 findings',
        `review-local: full text of the findings: ${details}`,
        `review-local: stamp written for ${fp} (round 1)`,
      ],
      err: [],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(stamps(cwd)).toEqual([`${fp}.findings.md`, `${fp}.json`]);
    expect(readStamp(cwd, fp)).toEqual({
      fingerprint: fp,
      head,
      round: 1,
      mode: 'full',
      findings: 2,
      reviewedAt: NOW.toISOString(),
    });
    expect(readFileSync(details, 'utf8')).toBe(
      [
        `# CodeRabbit CLI findings for ${head} (${fp})`,
        '',
        '## [major] supabase/schemas/10_quotes.sql:1-3 Missing RLS policy',
        '',
        'The table has no policy.\n\nAdd one per role.',
        '',
        '## [minor] supabase/schemas/10_quotes.sql:4 Name',
        '',
        '(no detail in the CLI output)',
        '',
      ].join('\n'),
    );
  });

  test('a diff that already has a stamp calls no CLI', () => {
    const cwd = repo();
    const head = commit(cwd, { 'notes/a.txt': 'one\n' });
    const fp = fingerprint(cwd);
    writeStamp(cwd, fp, { head, round: 1 });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        `review-local: the diff of ${head} (${fp}) already has a CodeRabbit CLI review`,
      ],
      err: [],
      calls: [],
    });
  });

  test('a review that does not complete writes no stamp and prints the CLI errors', () => {
    const cwd = repo();
    const head = commit(cwd, { 'notes/a.txt': 'one\n' });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], {
      cli: () => ({
        exitCode: 1,
        stdout: cliOutput({ type: 'error', message: 'Rate limit exceeded' }),
        stderr: 'boom\n',
      }),
    });
    expect(result).toEqual({
      code: 1,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
      ],
      err: [
        'coderabbit: Rate limit exceeded',
        'coderabbit: boom',
        'review-local: coderabbit exited with code 1',
        'review-local: the CodeRabbit CLI review did not complete; no stamp written',
      ],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('a review whose complete event has outcome failed writes no stamp and prints its message', () => {
    const cwd = repo();
    const head = commit(cwd, { 'notes/a.txt': 'one\n' });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], {
      cli: () => ({
        exitCode: 0,
        stdout: cliOutput({
          ...COMPLETE,
          outcome: 'failed',
          message: 'Could not read the base commit',
        }),
        stderr: '',
      }),
    });
    expect(result).toEqual({
      code: 1,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
      ],
      err: [
        'coderabbit: Could not read the base commit',
        'review-local: the CodeRabbit CLI review did not complete; no stamp written',
      ],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('a review that ends with another status writes no stamp', () => {
    const cwd = repo();
    commit(cwd, { 'notes/a.txt': 'one\n' });
    const result = run(cwd, [], {
      cli: () => ({
        exitCode: 0,
        stdout: cliOutput({ type: 'complete', status: 'review_skipped' }),
        stderr: '',
      }),
    });
    expect(result.code).toBe(1);
    expect(result.err).toEqual([
      'review-local: the CodeRabbit CLI ended with status "review_skipped", not "review_completed"; no stamp written',
    ]);
    expect(stamps(cwd)).toEqual([]);
  });

  test('a CLI that cannot start prints how to push without it', () => {
    const cwd = repo();
    commit(cwd, { 'notes/a.txt': 'one\n' });
    const result = run(cwd, [], {
      cli: () => {
        throw new Error('ENOENT');
      },
    });
    expect(result.code).toBe(1);
    expect(result.err).toEqual([
      'review-local: coderabbit could not start (ENOENT)',
      ...BYPASS,
    ]);
    expect(stamps(cwd)).toEqual([]);
  });

  test('round 2 reviews only the commits since a pushed stamped commit', () => {
    const cwd = repo();
    const first = commit(cwd, { 'notes/a.txt': 'one\n' });
    writeStamp(cwd, fingerprint(cwd), { head: first, round: 1 });
    git(cwd, 'update-ref', 'refs/remotes/origin/feature', first);
    const head = commit(cwd, { 'notes/a.txt': 'two\n' });
    const fp = fingerprint(cwd);
    const args = ['review', '--agent', '--committed', '--base-commit', first];
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        `review-local: incremental review (round 2) of the commits since ${first}`,
        `review-local: running coderabbit ${args.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 2)`,
      ],
      err: [],
      calls: [{ args, cwd }],
    });
    expect(readStamp(cwd, fp)).toEqual({
      fingerprint: fp,
      head,
      round: 2,
      mode: 'incremental',
      baseCommit: first,
      findings: 0,
      reviewedAt: NOW.toISOString(),
    });
  });

  test('round 2 reviews the whole diff when origin/main now reviews paths the earlier stamp left out', () => {
    const cwd = repo();
    // origin/main excludes auth/** when round 1 runs.
    const excluding =
      "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!auth/**'\n";
    const including = "reviews:\n  path_filters:\n    - '!bun.lock'\n";
    git(cwd, 'checkout', '--quiet', 'main');
    const excludingBase = commit(cwd, { '.coderabbit.yaml': excluding });
    git(cwd, 'update-ref', 'refs/remotes/origin/main', excludingBase);
    git(cwd, 'checkout', '--quiet', '-B', 'feature', excludingBase);
    const first = commit(cwd, {
      'auth/check.ts': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    writeStamp(cwd, fingerprint(cwd), { head: first, round: 1 });
    git(cwd, 'update-ref', 'refs/remotes/origin/feature', first);
    // origin/main drops the exclusion; the branch drops it too, without a merge.
    git(cwd, 'checkout', '--quiet', 'main');
    const includingBase = commit(cwd, { '.coderabbit.yaml': including });
    git(cwd, 'update-ref', 'refs/remotes/origin/main', includingBase);
    git(cwd, 'checkout', '--quiet', 'feature');
    const head = commit(cwd, {
      '.coderabbit.yaml': including,
      'supabase/schemas/10_quotes.sql': 'b\n',
    });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        `review-local: full review (round 2): the stamp of ${first} covers another diff than ${first} has now, so origin/main's exclusions changed`,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 2)`,
      ],
      err: [],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(readStamp(cwd, fp)).toEqual({
      fingerprint: fp,
      head,
      round: 2,
      mode: 'full',
      findings: 0,
      reviewedAt: NOW.toISOString(),
    });
  });

  test('round 2 reviews only the commits since a stamped commit that is not on origin', () => {
    const cwd = repo();
    const first = commit(cwd, { 'notes/a.txt': 'one\n' });
    writeStamp(cwd, fingerprint(cwd), { head: first, round: 1 });
    const head = commit(cwd, { 'notes/a.txt': 'two\n' });
    const fp = fingerprint(cwd);
    const args = ['review', '--agent', '--committed', '--base-commit', first];
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        `review-local: incremental review (round 2) of the commits since ${first}`,
        `review-local: running coderabbit ${args.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 2)`,
      ],
      err: [],
      calls: [{ args, cwd }],
    });
  });

  test('runs no CLI review when the branch has no .coderabbit.yaml, because the CLI would read another config file', () => {
    const cwd = repo();
    git(cwd, 'rm', '--quiet', '.coderabbit.yaml');
    commit(cwd, {
      '.coderabbit.yml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!auth/**'\n",
      'auth/check.ts': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        'review-local: the branch has no .coderabbit.yaml, so the CodeRabbit CLI would use another configuration that review:local does not check, and the stamp could cover paths it skips',
        'Keep .coderabbit.yaml on the branch, or push without a CLI review:',
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('reviews a branch with .coderabbit.yml next to .coderabbit.yaml, which the CLI reads first', () => {
    const cwd = repo();
    const head = commit(cwd, {
      '.coderabbit.yml': "reviews:\n  path_filters:\n    - '!auth/**'\n",
      'auth/check.ts': 'x\n',
    });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 1)`,
      ],
      err: [],
      calls: [{ args: CLI_ARGS, cwd }],
    });
  });

  test('runs no CLI review when origin/main excludes a changed path only in another case', () => {
    const cwd = repo();
    commit(cwd, {
      'Bun.lock': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        SKIPPED,
        '  Bun.lock',
        SKIPPED_FIX,
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('reviews a branch that changes a path origin/main excludes in the same case', () => {
    const cwd = repo();
    const head = commit(cwd, {
      'bun.lock': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 1)`,
      ],
      err: [],
      calls: [{ args: CLI_ARGS, cwd }],
    });
  });

  test('a stamp that names another fingerprint is neither a review nor a round', () => {
    const cwd = repo();
    const first = commit(cwd, { 'notes/a.txt': 'one\n' });
    mkdirSync(stampDir(cwd), { recursive: true });
    writeFileSync(
      join(stampDir(cwd), `${fingerprint(cwd)}.json`),
      JSON.stringify({ fingerprint: 'other', head: first, round: 2 }),
    );
    const result = run(cwd, [], { cli: completeCli() });
    expect(result.code).toBe(0);
    expect(result.out[0]).toBe(FIRST_ROUND);
    expect(result.calls).toEqual([{ args: CLI_ARGS, cwd }]);
  });

  test('writes no stamp when HEAD changes the diff while the CLI runs', () => {
    const cwd = repo();
    const head = commit(cwd, { 'notes/a.txt': 'one\n' });
    const fp = fingerprint(cwd);
    let after = '';
    const result = run(cwd, [], {
      cli: () => {
        after = commit(cwd, { 'notes/a.txt': 'two\n' });
        return completeCli()();
      },
    });
    expect(result).toEqual({
      code: 1,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
      ],
      err: [
        `review-local: HEAD changed while the CLI ran (${head} -> ${after}); no stamp written, run it again`,
      ],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('writes no stamp when origin/main changes the diff while the CLI runs and HEAD does not', () => {
    const cwd = repo();
    const head = commit(cwd, {
      'notes/a.txt': 'one\n',
      'notes/b.md': 'two\n',
    });
    const fp = fingerprint(cwd);
    let moved = '';
    const result = run(cwd, [], {
      cli: () => {
        // origin/main now excludes notes/*.md: a fetch during the review.
        git(cwd, 'checkout', '--quiet', '--detach', 'origin/main');
        moved = commit(cwd, {
          '.coderabbit.yaml':
            "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!notes/*.md'\n",
        });
        git(cwd, 'update-ref', 'refs/remotes/origin/main', moved);
        git(cwd, 'checkout', '--quiet', 'feature');
        return completeCli()();
      },
    });
    const now = fingerprint(cwd, head);
    expect(now).not.toBe(fp);
    expect(result).toEqual({
      code: 1,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
      ],
      err: [
        `review-local: the comparison with origin/main changed while the CLI ran (${fp} -> ${now}); no stamp written, run it again`,
      ],
      calls: [{ args: CLI_ARGS, cwd }],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('runs no CLI review when the branch excludes changed paths that origin/main reviews', () => {
    const cwd = repo();
    commit(cwd, {
      '.coderabbit.yaml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!auth/**'\n",
      'auth/check.ts': 'x\n',
      'auth/role.ts': 'y\n',
      'notes/a.txt': 'one\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        SKIPPED,
        '  auth/check.ts',
        '  auth/role.ts',
        SKIPPED_FIX,
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('runs no CLI review when a branch filter uses braces, which git pathspecs cannot match', () => {
    const cwd = repo();
    commit(cwd, {
      '.coderabbit.yaml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!auth/{check,role}.ts'\n",
      'auth/check.ts': 'x\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        "review-local: the branch's .coderabbit.yaml has path filters with braces, which review:local cannot match the way CodeRabbit does, so the stamp could cover paths the CLI skips:",
        '  !auth/{check,role}.ts',
        'Write each pattern without braces, or push without a CLI review:',
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('runs no CLI review when the branch adds a positive filter that leaves changed paths out', () => {
    const cwd = repo();
    commit(cwd, {
      '.coderabbit.yaml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - 'supabase/**'\n",
      'auth/check.ts': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        SKIPPED,
        '  .coderabbit.yaml',
        '  auth/check.ts',
        SKIPPED_FIX,
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('matches a new exclusion without case, as CodeRabbit does', () => {
    const cwd = repo();
    commit(cwd, {
      '.coderabbit.yaml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!AUTH/**'\n",
      'auth/check.ts': 'x\n',
      'supabase/schemas/10_quotes.sql': 'a\n',
    });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        SKIPPED,
        '  auth/check.ts',
        SKIPPED_FIX,
        '  CODERABBIT_CLI_SKIP="<reason>" git push',
      ],
      calls: [],
    });
    expect(stamps(cwd)).toEqual([]);
  });

  test('reviews a branch whose new exclusions match none of its changes', () => {
    const cwd = repo();
    const head = commit(cwd, {
      '.coderabbit.yaml':
        "reviews:\n  path_filters:\n    - '!bun.lock'\n    - '!design/**'\n",
      'auth/check.ts': 'x\n',
    });
    const fp = fingerprint(cwd);
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({
      code: 0,
      out: [
        FIRST_ROUND,
        `review-local: running coderabbit ${CLI_ARGS.join(' ')} on ${head} (${fp})`,
        'review-local: 0 findings',
        `review-local: stamp written for ${fp} (round 1)`,
      ],
      err: [],
      calls: [{ args: CLI_ARGS, cwd }],
    });
  });

  test('from round 3 it runs no CLI review and prints the skip command', () => {
    const cwd = repo();
    const second = commit(cwd, { 'notes/a.txt': 'one\n' });
    writeStamp(cwd, fingerprint(cwd), { head: second, round: 2 });
    commit(cwd, { 'notes/a.txt': 'two\n' });
    const result = run(cwd, [], { cli: completeCli() });
    expect(result).toEqual({ code: 1, out: [], err: CAP(3), calls: [] });
    expect(stamps(cwd)).toHaveLength(1);
  });
});

describe('review:local --pre-push', () => {
  test('CODERABBIT_CLI_SKIP skips the check and prints the reason', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const result = run(cwd, ['--pre-push'], {
      stdin: pushLine(head),
      env: { CODERABBIT_CLI_SKIP: 'CLI quota spent' },
    });
    expect(result).toEqual({
      code: 0,
      out: [
        'review-local: CODERABBIT_CLI_SKIP: CLI quota spent; CodeRabbit CLI check skipped',
      ],
      err: [],
      calls: [],
    });
  });

  test('passes a push that changes no critical path', () => {
    const cwd = repo();
    const head = commit(cwd, { 'apps/mobile/src/app/index.tsx': 'x\n' });
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 0,
      out: ['review-local: feature: no critical path changed'],
      err: [],
      calls: [],
    });
  });

  test('refuses a critical push without a stamp for its diff', () => {
    const cwd = repo();
    const head = commit(cwd, {
      'supabase/schemas/10_quotes.sql': 'a\n',
      'packages/pricing/src/price.ts': 'p\n',
      'docs/notes.md': 'n\n',
    });
    const fp = fingerprint(cwd);
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        `review-local: feature changes critical paths without a CodeRabbit CLI review of its diff (${fp}):`,
        '  packages/pricing/src/price.ts',
        '  supabase/schemas/10_quotes.sql',
        'Review it with:',
        '  bun run review:local',
        STALE_BASE,
        ...BYPASS,
      ],
      calls: [],
    });
  });

  test('refuses a critical push whose stamp names another fingerprint', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const fp = fingerprint(cwd);
    mkdirSync(stampDir(cwd), { recursive: true });
    writeFileSync(join(stampDir(cwd), `${fp}.json`), '{"fingerprint":"other"}');
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        `review-local: feature changes critical paths without a CodeRabbit CLI review of its diff (${fp}):`,
        '  supabase/schemas/10_quotes.sql',
        'Review it with:',
        '  bun run review:local',
        STALE_BASE,
        ...BYPASS,
      ],
      calls: [],
    });
  });

  test('a git error, such as no local origin/main, refuses the push and prints how to push without the check', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    git(cwd, 'update-ref', '-d', 'refs/remotes/origin/main');
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        'review-local: git merge-base failed: fatal: Not a valid object name origin/main',
        ...BYPASS,
      ],
      calls: [],
    });
  });

  test('a refused branch that is not checked out is reviewed after checking it out', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const fp = fingerprint(cwd);
    git(cwd, 'checkout', '--quiet', 'main');
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        `review-local: feature changes critical paths without a CodeRabbit CLI review of its diff (${fp}):`,
        '  supabase/schemas/10_quotes.sql',
        'Check it out and review it with:',
        '  git checkout feature',
        '  bun run review:local',
        STALE_BASE,
        ...BYPASS,
      ],
      calls: [],
    });
  });

  test('passes a critical push with a stamp for its diff', () => {
    const cwd = repo();
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    const fp = fingerprint(cwd);
    writeStamp(cwd, fp, { head, round: 1 });
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 0,
      out: [`review-local: feature: CodeRabbit CLI reviewed this diff (${fp})`],
      err: [],
      calls: [],
    });
  });

  test('a refused branch with two CLI rounds gets the skip command instead of another review', () => {
    const cwd = repo();
    const second = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'a\n' });
    writeStamp(cwd, fingerprint(cwd), { head: second, round: 2 });
    const head = commit(cwd, { 'supabase/schemas/10_quotes.sql': 'b\n' });
    const fp = fingerprint(cwd);
    const result = run(cwd, ['--pre-push'], { stdin: pushLine(head) });
    expect(result).toEqual({
      code: 1,
      out: [],
      err: [
        `review-local: feature changes critical paths without a CodeRabbit CLI review of its diff (${fp}):`,
        '  supabase/schemas/10_quotes.sql',
        ...CAP(3),
        STALE_BASE,
        ...BYPASS,
      ],
      calls: [],
    });
  });

  test('passes a branch deletion and a push with no refs', () => {
    const cwd = repo();
    const deletion = run(cwd, ['--pre-push'], {
      stdin: `(delete) ${ZERO} refs/heads/old ${'a'.repeat(40)}\n`,
    });
    expect(deletion).toEqual({
      code: 0,
      out: ['review-local: refs/heads/old: deletion, nothing to review'],
      err: [],
      calls: [],
    });
    const empty = run(cwd, ['--pre-push'], { stdin: '' });
    expect(empty).toEqual({
      code: 0,
      out: ['review-local: git sent no refs: nothing is pushed'],
      err: [],
      calls: [],
    });
  });
});

describe('command line', () => {
  test('--help prints the usage', () => {
    const result = Bun.spawnSync([process.execPath, SCRIPT, '--help'], {
      env: GIT_ENV,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).toBe(`${HELP.join('\n')}\n`);
    expect(result.stderr.toString()).toBe('');
  });
});
