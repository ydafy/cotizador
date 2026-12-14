import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dir, 'check-migration-order.ts');
const scratch = mkdtempSync(join(tmpdir(), 'check-migration-order-'));
let repoCount = 0;

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function git(cwd: string, args: string[]) {
  const result = Bun.spawnSync(
    [
      'git',
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    { cwd, stdout: 'pipe', stderr: 'pipe' },
  );
  if (result.exitCode !== 0)
    throw new Error(`git ${args.join(' ')}: ${result.stderr.toString()}`);
}

function commitFiles(cwd: string, files: string[]) {
  for (const file of files) {
    mkdirSync(join(cwd, file, '..'), { recursive: true });
    writeFileSync(join(cwd, file), '-- migration\n');
  }
  git(cwd, ['add', '--all']);
  git(cwd, ['commit', '--allow-empty', '--quiet', '-m', 'chore: commit']);
}

/**
 * A repository whose first commit is the base branch and whose second commit
 * is the pull request, as in CI's merge checkout, where the base is `HEAD^1`.
 */
function repo(base: string[], added: string[]) {
  const cwd = join(scratch, `repo-${repoCount++}`);
  mkdirSync(cwd);
  git(cwd, ['init', '--quiet']);
  commitFiles(cwd, base);
  commitFiles(cwd, added);
  return cwd;
}

function run(
  cwd: string,
  args: string[],
  env: Record<string, string | undefined> = process.env,
) {
  const result = Bun.spawnSync([process.execPath, SCRIPT, ...args], {
    cwd,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

const M = (name: string) => `supabase/migrations/${name}`;
const BASE = [M('20261214012226_project_defaults.sql')];
const USAGE =
  'migration-order: usage: bun scripts/ci/check-migration-order.ts --base <commit>\n';
const tooOld = (file: string, timestamp: string) =>
  `migration-order: ${M(file)} has timestamp ${timestamp}, not newer than 20261214012226, the newest migration on the base branch. ` +
  'Rename it with a newer timestamp (`supabase migration new` writes one).\n';

describe('passes', () => {
  test('a migration newer than every migration on the base branch', () => {
    const cwd = repo(BASE, [M('20261215000000_quotes.sql')]);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 0,
      stdout:
        'migration-order: 1 new migration is newer than 20261214012226.\n',
      stderr: '',
    });
  });

  test('a pull request without new migrations', () => {
    const cwd = repo(BASE, ['apps/admin/src/main.tsx']);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 0,
      stdout: 'migration-order: no new migrations.\n',
      stderr: '',
    });
  });

  test('the first migrations, when the base branch has none', () => {
    const cwd = repo(
      ['README.md'],
      [M('20261201000000_a.sql'), M('20261202000000_b.sql')],
    );
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 0,
      stdout: 'migration-order: 2 new migrations, none on the base branch.\n',
      stderr: '',
    });
  });
});

describe('fails', () => {
  test('a migration with the same timestamp as the newest on the base branch', () => {
    const cwd = repo(BASE, [M('20261214012226_quotes.sql')]);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: tooOld('20261214012226_quotes.sql', '20261214012226'),
    });
  });

  test('every migration older than the newest on the base branch', () => {
    const cwd = repo(BASE, [
      M('20261213000000_old.sql'),
      M('20261216000000_new.sql'),
      M('20260101000000_older.sql'),
    ]);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 1,
      stdout: '',
      stderr:
        tooOld('20260101000000_older.sql', '20260101000000') +
        tooOld('20261213000000_old.sql', '20261213000000'),
    });
  });

  // Git quotes a non-ASCII path by default ("...cotizaci\303\263n.sql"), which
  // would hide the file from the check.
  test('a migration with a non-ASCII name older than the newest on the base branch', () => {
    const cwd = repo(BASE, [M('20261213000000_cotización.sql')]);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: tooOld('20261213000000_cotización.sql', '20261213000000'),
    });
  });

  test('a migration name without a 14-digit timestamp', () => {
    const cwd = repo(BASE, [M('quotes.sql')]);
    expect(run(cwd, ['--base', 'HEAD^1'])).toEqual({
      exitCode: 1,
      stdout: '',
      stderr: `migration-order: ${M('quotes.sql')} does not start with a 14-digit timestamp and an underscore.\n`,
    });
  });
});

describe('usage errors', () => {
  test.each([[[]], [['--base']], [['HEAD^1']], [['--base', 'a', 'extra']]])(
    'arguments %p',
    (args) => {
      const cwd = repo(BASE, []);
      expect(run(cwd, args)).toEqual({
        exitCode: 2,
        stdout: '',
        stderr: USAGE,
      });
    },
  );

  test('a base commit git cannot find', () => {
    const cwd = repo(BASE, []);
    const result = run(cwd, ['--base', 'no-such-ref']);
    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toStartWith(
      'migration-order: git could not read the base commit no-such-ref: ',
    );
  });

  test('git cannot be started', () => {
    const cwd = repo(BASE, []);
    // PATH holds only an empty folder, so there is no git to start; bun runs
    // from its absolute path. An empty PATH is not enough: on Linux the system
    // falls back to /usr/bin and finds git there.
    const noGit = join(scratch, 'no-git');
    mkdirSync(noGit, { recursive: true });
    const result = run(cwd, ['--base', 'HEAD^1'], {
      ...process.env,
      PATH: noGit,
      Path: undefined,
    });
    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toStartWith('migration-order: could not start git: ');
  });
});
