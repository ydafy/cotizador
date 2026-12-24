import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { trashDestination } from './worktree-clean';

// Runs the real command against a throwaway repository: a bare origin, a main
// clone named `repo`, and worktrees under `repo-worktrees`. A stub `gh` first
// on PATH answers `gh pr list` from FAKE_OPEN_PRS (comma-separated branches
// with an open pull request) or fails when FAKE_GH_FAILS is set. When
// FAKE_GH_WRITES names a file, it writes that file first, like an editor that
// saves during the checks. Tests that put `gitbin` first on PATH get a stub
// `git` that runs the real one, except `git worktree list` fails while the
// file named by FAKE_GIT_LIST_FAILS_AFTER exists, `git worktree move` fails
// when FAKE_GIT_MOVE_FAILS is set, a move into `.trash` fails once when
// FAKE_GIT_MOVE_FAILS_ONCE names a file that does not exist yet (it creates
// it), a move into `.trash` fails with the error FAKE_GIT_MOVE_ERROR when it
// is set, a move out of `.trash` fails when
// FAKE_GIT_MOVE_BACK_FAILS is set, `git ls-files` fails when
// FAKE_GIT_LSFILES_FAILS is set, a `git worktree move` into `.trash` that
// succeeds then replaces the link named by FAKE_GIT_REPLACE_LINK (relative to
// the moved worktree) with a real folder holding precious.txt, so the command
// cannot unlink it, and `git worktree remove` stops halfway
// when FAKE_GIT_REMOVE_STOPS is `unlocked` or `locked`: it drops the
// registration and the `.git` file, keeps the rest and fails, like git on
// Windows when a file is locked. With `locked` it also keeps the folder from
// being deleted: on Windows a process runs with the folder as its working
// folder and its pid goes to the file named by FAKE_LOCK_PID; elsewhere a
// subfolder loses its write permission. The test unlocks it afterwards.
// origin/main has a .gitignore with the patterns of IGNORE. Nothing outside
// the temp folder is touched. FAKE_LOCKS is `unavailable` for every test, so
// the command never runs File Locksmith, PowerShell or taskkill; `missing`
// acts as Windows without File Locksmith. A test that closes processes points
// FAKE_LOCKS to a JSON file with the lockers, the process snapshot in the
// shape PowerShell prints, the snapshot every later listing returns, our own
// ancestry, the PIDs whose closing fails and the PIDs that survive it, and
// the command appends each PID it would close to the file named by
// FAKE_KILL_LOG. Its clock is fake, so the command never waits.
//
// Stub `supabase` and `docker` commands are first on PATH too, so no test
// lists, stops or destroys a real stack or talks to Docker. `supabase stack
// list` prints the JSON file named by FAKE_STACKS (no stacks when unset), or
// fails when FAKE_SUPABASE_FAILS is set. `supabase stack destroy` appends its
// arguments to the file named by FAKE_STACK_LOG, with whether the stack's
// project folder still exists, fails for the ids in FAKE_DESTROY_FAILS, and
// otherwise drops the stack from FAKE_STACKS. `docker ps` prints the stack ids
// in FAKE_DOCKER_RUNNING, one per line, or fails when FAKE_DOCKER_FAILS is set.

const SCRIPT = join(import.meta.dir, 'worktree-clean.ts');
const LEFTOVER =
  'is left over from a removal that stopped halfway, after git checked it for uncommitted work';
const LOCKED_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again: it finishes the removal';
const MOVE_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again';
const ONLY_COPY =
  'is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune';
const IGNORE = [
  'node_modules/',
  '.turbo/',
  'dist/',
  '*.log',
  '.codegraph/',
  '.env*',
  'unknown-cache/',
  'node_modules_backup/',
  '',
].join('\n');
// Every test spawns git several times: slow on Windows.
const TIMEOUT_MS = 30_000;

let root = '';
let main = '';
let env: Record<string, string> = {};
let pathKey = 'PATH';
let gitBin = '';

function sh(cmd: string[], cwd: string) {
  const result = Bun.spawnSync(cmd, {
    cwd,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0)
    throw new Error(`${cmd.join(' ')}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

function clean(args: string[], extra: Record<string, string> = {}, cwd = main) {
  const result = Bun.spawnSync([process.execPath, SCRIPT, ...args], {
    cwd,
    env: { ...env, ...extra },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

function commit(cwd: string, file: string) {
  writeFileSync(join(cwd, file), file);
  sh(['git', 'add', file], cwd);
  sh(['git', 'commit', '-q', '-m', file], cwd);
}

const branches = () =>
  sh(['git', 'branch', '--format=%(refname:short)'], main).split('\n');
const worktreeList = () =>
  sh(['git', 'worktree', 'list', '--porcelain'], main)
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length));

/** A worktree on branch feat/<name> with one commit; merged when asked. */
function worktree(name: string, merged: boolean) {
  const wt = `${main}-worktrees/${name}`;
  sh(['git', 'fetch', '-q', 'origin'], main);
  sh(
    ['git', 'worktree', 'add', '-q', '-b', `feat/${name}`, wt, 'origin/main'],
    main,
  );
  commit(wt, `${name}.md`);
  if (merged) sh(['git', 'push', '-q', 'origin', `feat/${name}:main`], wt);
  return wt;
}

/** Where the command moves a worktree before `git worktree remove`. */
const trash = () => `${main}-worktrees/.trash`;
/** The trash entry of the worktree <main>-worktrees/<name>. */
const trashed = (name: string) =>
  trashDestination(main, `${main}-worktrees/${name}`);
/** Any entry in the trash, such as a leftover folder. */
const inTrash = (entry: string) => `${trash()}/${entry}`;
const trashEntries = () =>
  existsSync(trash()) ? readdirSync(trash()).toSorted() : [];

/** The environment that puts the stub `git` first on PATH. */
const withStubGit = (extra: Record<string, string>) => ({
  ...extra,
  [pathKey]: `${gitBin}${delimiter}${env[pathKey] ?? ''}`,
});

/** Undo what the stub `git` did to keep a folder from being deleted. */
function unlock(dir: string, pidFile: string) {
  if (process.platform !== 'win32') {
    if (existsSync(join(dir, 'locked'))) chmodSync(join(dir, 'locked'), 0o700);
    return;
  }
  if (!existsSync(pidFile)) return;
  const pid = Number(readFileSync(pidFile, 'utf8'));
  try {
    process.kill(pid);
  } catch {
    return; // already gone
  }
  // Windows releases the working folder once the process has exited.
  for (let i = 0; i < 50; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    Bun.sleepSync(100);
  }
}

/**
 * Keeps a folder from being deleted, like the stub `git` does: on Windows a
 * process runs with the folder as its working folder, elsewhere a subfolder
 * loses its write permission. Undo it with unlock().
 */
function lockFolder(dir: string, pidFile: string) {
  if (process.platform !== 'win32') {
    mkdirSync(join(dir, 'locked'), { recursive: true });
    writeFileSync(join(dir, 'locked', 'file'), 'locked');
    chmodSync(join(dir, 'locked'), 0o500);
    return;
  }
  const child = spawn(
    process.execPath,
    ['-e', 'setTimeout(() => {}, 120000)'],
    { cwd: dir, detached: true, stdio: 'ignore' },
  );
  writeFileSync(pidFile, String(child.pid));
  child.unref();
}

/** Windows can keep a folder busy for a moment after the process that held it exits. */
function removeEventually(dir: string) {
  for (let i = 0; i < 20; i++) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      Bun.sleepSync(200);
    }
  }
  rmSync(dir, { recursive: true, force: true });
}

function expectUntouched(wt: string, branch: string, files: string[]) {
  expect(existsSync(wt)).toBe(true);
  expect(worktreeList()).toContain(wt);
  expect(branches()).toContain(branch);
  for (const file of files)
    expect(readFileSync(join(wt, file), 'utf8')).toBe(file);
}

const RISK = (wt: string, list: string) =>
  `ignored files that exist only in ${wt} would be deleted: ${list}: move them out, or add --discard-ignored to delete them`;

/** The steps that remove the merged worktree feat/<name> through the trash. */
const removed = (wt: string, name: string, apply = true) => [
  `[worktree-clean] ${apply ? 'run' : 'would run'}: git worktree move ${wt} ${trashed(name)}`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: git worktree remove ${trashed(name)}`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: git worktree prune`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: git branch -D feat/${name} (merged into origin/main)`,
];

function expectRemoved(wt: string, name: string) {
  expect(existsSync(wt)).toBe(false);
  expect(worktreeList()).not.toContain(wt);
  expect(branches()).not.toContain(`feat/${name}`);
  expect(trashEntries()).toEqual([]);
}

const mainEnv = () => join(main, '.env.local');

/** A folder outside every worktree, holding keep.txt. */
function outsideFolder(name: string) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'keep.txt'), 'keep.txt');
  return dir;
}

/** A junction on Windows, a folder symlink elsewhere: git follows either one. */
function linkFolder(target: string, path: string) {
  mkdirSync(join(path, '..'), { recursive: true });
  symlinkSync(target, path, process.platform === 'win32' ? 'junction' : 'dir');
}

const keeps = (dir: string) =>
  expect(readFileSync(join(dir, 'keep.txt'), 'utf8')).toBe('keep.txt');

/** Steps with unlink lines after the move, for the merged worktree feat/<name>. */
function removedWithUnlinks(
  wt: string,
  name: string,
  links: string[],
  apply = true,
) {
  const [move, ...rest] = removed(wt, name, apply);
  return [
    move,
    ...links.map(
      (link) =>
        `[worktree-clean] ${apply ? 'run' : 'would run'}: unlink ${trashed(name)}/${link} (its target outside the worktree is kept)`,
    ),
    ...rest,
  ];
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'worktree-clean-'));
  const gitConfig = join(root, 'gitconfig');
  writeFileSync(
    gitConfig,
    '[user]\n\tname = Scratch\n\temail = scratch@example.com\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n[core]\n\tautocrlf = false\n\thooksPath = no-hooks\n',
  );
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(
    join(bin, 'gh.ts'),
    [
      "import { writeFileSync } from 'node:fs';",
      "if (process.env.FAKE_GH_WRITES) writeFileSync(process.env.FAKE_GH_WRITES, 'late edit');",
      'const args = Bun.argv.slice(2);',
      "if (process.env.FAKE_GH_FAILS) { console.error('gh: not logged in'); process.exit(1); }",
      "const head = args[args.indexOf('--head') + 1];",
      "const open = (process.env.FAKE_OPEN_PRS ?? '').split(',');",
      "console.log(open.includes(head ?? '') ? '[{\"number\":7}]' : '[]');",
    ].join('\n'),
  );
  writeFileSync(
    join(bin, 'gh'),
    '#!/bin/sh\nexec bun "$(dirname "$0")/gh.ts" "$@"\n',
    { mode: 0o755 },
  );
  writeFileSync(join(bin, 'gh.cmd'), '@bun "%~dp0gh.ts" %*\r\n');
  writeFileSync(
    join(bin, 'supabase.ts'),
    [
      "import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';",
      'const args = Bun.argv.slice(2);',
      'const file = process.env.FAKE_STACKS;',
      'type Listed = { id: string; project_root: string };',
      'const read = (): { stacks: Listed[] } =>',
      "  file ? JSON.parse(readFileSync(file, 'utf8')) : { stacks: [] };",
      "if (args.join(' ') === 'stack list --output-format json') {",
      "  if (process.env.FAKE_SUPABASE_FAILS) { console.error('failed to read the stacks'); process.exit(1); }",
      '  console.log(JSON.stringify(read()));',
      '  process.exit(0);',
      '}',
      "if (args.length === 5 && args.slice(0, 3).join(' ') === 'stack destroy --stack' && args[4] === '--yes') {",
      "  const id = args[3] ?? '';",
      '  const data = read();',
      '  const found = data.stacks.find((s) => s.id === id);',
      "  const folder = found ? (existsSync(found.project_root) ? ' (folder present)' : ' (folder gone)') : '';",
      "  appendFileSync(process.env.FAKE_STACK_LOG ?? '', `${args.join(' ')}${folder}\\n`);",
      "  if ((process.env.FAKE_DESTROY_FAILS ?? '').split(',').includes(id)) { console.error(`failed to destroy ${id}`); process.exit(1); }",
      '  if (file) writeFileSync(file, JSON.stringify({ stacks: data.stacks.filter((s) => s.id !== id) }));',
      '  process.exit(0);',
      '}',
      "console.error(`stub supabase: unexpected arguments ${args.join(' ')}`);",
      'process.exit(2);',
    ].join('\n'),
  );
  writeFileSync(
    join(bin, 'supabase'),
    '#!/bin/sh\nexec bun "$(dirname "$0")/supabase.ts" "$@"\n',
    { mode: 0o755 },
  );
  writeFileSync(join(bin, 'supabase.cmd'), '@bun "%~dp0supabase.ts" %*\r\n');
  writeFileSync(
    join(bin, 'docker.ts'),
    [
      'const args = Bun.argv.slice(2);',
      "if (args.join(' ') !== 'ps --format {{.Label `com.supabase.stack`}}') {",
      "  console.error(`stub docker: unexpected arguments ${args.join(' ')}`);",
      '  process.exit(2);',
      '}',
      "if (process.env.FAKE_DOCKER_FAILS) { console.error('error during connect: the Docker daemon is not running'); process.exit(1); }",
      "for (const id of (process.env.FAKE_DOCKER_RUNNING ?? '').split(',').filter(Boolean)) console.log(id);",
    ].join('\n'),
  );
  writeFileSync(
    join(bin, 'docker'),
    '#!/bin/sh\nexec bun "$(dirname "$0")/docker.ts" "$@"\n',
    { mode: 0o755 },
  );
  writeFileSync(join(bin, 'docker.cmd'), '@bun "%~dp0docker.ts" %*\r\n');
  gitBin = join(root, 'gitbin');
  mkdirSync(gitBin);
  writeFileSync(
    join(gitBin, 'git.ts'),
    [
      "import { spawn } from 'node:child_process';",
      "import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';",
      'const args = Bun.argv.slice(2);',
      "const worktree = (sub: string) => args.includes('worktree') && args.includes(sub);",
      'const marker = process.env.FAKE_GIT_LIST_FAILS_AFTER;',
      "if (marker && existsSync(marker) && worktree('list')) {",
      "  console.error('fatal: unable to read the worktree list');",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_MOVE_BACK_FAILS && worktree('move') && (args.at(-2) ?? '').replace(/\\\\/g, '/').includes('/.trash/')) {",
      '  const [src, dst] = args.slice(-2);',
      "  console.error(`fatal: failed to move '${src}' to '${dst}': Permission denied`);",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_LSFILES_FAILS && args.includes('ls-files')) {",
      "  console.error('fatal: unable to list the ignored files');",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_MOVE_ERROR && worktree('move') && (args.at(-1) ?? '').replace(/\\\\/g, '/').includes('/.trash/')) {",
      '  console.error(process.env.FAKE_GIT_MOVE_ERROR);',
      '  process.exit(128);',
      '}',
      'const once = process.env.FAKE_GIT_MOVE_FAILS_ONCE;',
      "if (once && !existsSync(once) && worktree('move') && (args.at(-1) ?? '').replace(/\\\\/g, '/').includes('/.trash/')) {",
      "  writeFileSync(once, 'failed');",
      '  const [src, dst] = args.slice(-2);',
      "  console.error(`fatal: failed to move '${src}' to '${dst}': Permission denied`);",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_MOVE_FAILS && worktree('move')) {",
      '  const [src, dst] = args.slice(-2);',
      "  console.error(`fatal: failed to move '${src}' to '${dst}': Permission denied`);",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_REPLACE_LINK && worktree('move') && (args.at(-1) ?? '').replace(/\\\\/g, '/').includes('/.trash/')) {",
      "  const moved = Bun.spawnSync([process.env.FAKE_REAL_GIT ?? 'git', ...args], { stdio: ['inherit', 'inherit', 'inherit'] });",
      '  if (moved.exitCode === 0) {',
      '    const link = `${args.at(-1)}/${process.env.FAKE_GIT_REPLACE_LINK}`;',
      '    unlinkSync(link);',
      '    mkdirSync(link);',
      "    writeFileSync(`${link}/precious.txt`, 'precious.txt');",
      '  }',
      '  process.exit(moved.exitCode ?? 1);',
      '}',
      'const stops = process.env.FAKE_GIT_REMOVE_STOPS;',
      "if (stops && worktree('remove')) {",
      "  const target = args.at(-1) ?? '';",
      '  const gitFile = `${target}/.git`;',
      "  const admin = /^gitdir:\\s*(.+?)\\s*$/m.exec(readFileSync(gitFile, 'utf8'))?.[1] ?? '';",
      '  rmSync(admin, { recursive: true, force: true });',
      '  rmSync(gitFile);',
      "  if (stops === 'locked' && process.platform === 'win32') {",
      "    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { cwd: target, detached: true, stdio: 'ignore' });",
      "    writeFileSync(process.env.FAKE_LOCK_PID ?? '', String(child.pid));",
      '    child.unref();',
      "  } else if (stops === 'locked') {",
      '    mkdirSync(`${target}/locked`);',
      "    writeFileSync(`${target}/locked/file`, 'locked');",
      '    chmodSync(`${target}/locked`, 0o500);',
      '  }',
      "  console.error(`error: failed to delete '${target}': Permission denied`);",
      '  process.exit(255);',
      '}',
      "const real = Bun.spawnSync([process.env.FAKE_REAL_GIT ?? 'git', ...args], { stdio: ['inherit', 'inherit', 'inherit'] });",
      'process.exit(real.exitCode ?? 1);',
    ].join('\n'),
  );
  writeFileSync(
    join(gitBin, 'git'),
    '#!/bin/sh\nexec bun "$(dirname "$0")/git.ts" "$@"\n',
    { mode: 0o755 },
  );
  writeFileSync(join(gitBin, 'git.cmd'), '@bun "%~dp0git.ts" %*\r\n');
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !entry[0].toUpperCase().startsWith('GIT_'),
    ),
  );
  pathKey =
    Object.keys(inherited).find((key) => key.toUpperCase() === 'PATH') ??
    'PATH';
  env = {
    ...inherited,
    [pathKey]: `${bin}${delimiter}${inherited[pathKey] ?? ''}`,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: gitConfig,
    FAKE_REAL_GIT: Bun.which('git') ?? 'git',
    FAKE_LOCKS: 'unavailable',
  };
  sh(['git', 'init', '-q', '--bare', '-b', 'main', 'origin.git'], root);
  sh(['git', 'clone', '-q', 'origin.git', 'repo'], root);
  commit(join(root, 'repo'), 'readme.md');
  writeFileSync(join(root, 'repo', '.gitignore'), IGNORE);
  sh(['git', 'add', '.gitignore'], join(root, 'repo'));
  sh(['git', 'commit', '-q', '-m', 'gitignore'], join(root, 'repo'));
  sh(['git', 'push', '-q', 'origin', 'HEAD:main'], join(root, 'repo'));
  // git prints its own spelling of the path; the command prints that one.
  main = sh(['git', 'rev-parse', '--show-toplevel'], join(root, 'repo'));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('worktree:clean', () => {
  test(
    'prints the plan and changes nothing without --yes',
    () => {
      const wt = worktree('plan', true);
      expect(clean(['plan'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] would run: git worktree move ${wt} ${trashed('plan')}`,
          `[worktree-clean] would run: git worktree remove ${trashed('plan')}`,
          '[worktree-clean] would run: git worktree prune',
          '[worktree-clean] would run: git branch -D feat/plan (merged into origin/main)',
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(true);
      expect(worktreeList()).toContain(wt);
      expect(branches()).toContain('feat/plan');
    },
    TIMEOUT_MS,
  );

  test(
    '--yes removes a merged worktree, its registration and its branch',
    () => {
      const wt = worktree('merged', true);
      expect(clean(['merged', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] run: git worktree move ${wt} ${trashed('merged')}`,
          `[worktree-clean] run: git worktree remove ${trashed('merged')}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] run: git branch -D feat/merged (merged into origin/main)',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(worktreeList()).not.toContain(wt);
      expect(branches()).not.toContain('feat/merged');
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'compares with origin/main after a fetch, not with the upstream',
    () => {
      const wt = worktree('upstream', false);
      // The upstream lags behind; origin/main gets the commit from elsewhere.
      sh(['git', 'push', '-q', '-u', 'origin', 'feat/upstream'], wt);
      commit(wt, 'later.md');
      const other = join(root, 'other');
      sh(['git', 'clone', '-q', join(root, 'origin.git'), other], root);
      sh(['git', 'fetch', '-q', wt, 'feat/upstream'], other);
      sh(['git', 'push', '-q', 'origin', 'FETCH_HEAD:main'], other);
      expect(clean(['upstream', '--yes']).exitCode).toBe(0);
      expect(branches()).not.toContain('feat/upstream');
    },
    TIMEOUT_MS,
  );

  test(
    'keeps an unmerged branch and still removes the worktree',
    () => {
      const wt = worktree('unmerged', false);
      expect(clean(['unmerged', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          '[worktree-clean] warning: branch feat/unmerged is not merged into origin/main: it is kept',
          `[worktree-clean] run: git worktree move ${wt} ${trashed('unmerged')}`,
          `[worktree-clean] run: git worktree remove ${trashed('unmerged')}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(branches()).toContain('feat/unmerged');
    },
    TIMEOUT_MS,
  );

  test(
    '--yes removes a clean detached HEAD that is in origin/main',
    () => {
      const wt = `${main}-worktrees/detached`;
      sh(['git', 'fetch', '-q', 'origin'], main);
      sh(['git', 'worktree', 'add', '-q', '--detach', wt, 'origin/main'], main);
      expect(clean(['detached', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] run: git worktree move ${wt} ${trashed('detached')}`,
          `[worktree-clean] run: git worktree remove ${trashed('detached')}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(worktreeList()).not.toContain(wt);
    },
    TIMEOUT_MS,
  );

  describe('refuses and changes nothing', () => {
    test(
      'a tracked change, even when GIT_DIR and GIT_WORK_TREE point to the main checkout',
      () => {
        const wt = worktree('gitdir-env', true);
        writeFileSync(join(wt, 'gitdir-env.md'), 'edited');
        expect(
          clean(['gitdir-env', '--yes'], {
            GIT_DIR: join(main, '.git'),
            GIT_WORK_TREE: main,
          }),
        ).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: uncommitted changes in ${wt}: gitdir-env.md\n`,
        });
        expect(readFileSync(join(wt, 'gitdir-env.md'), 'utf8')).toBe('edited');
        expectUntouched(wt, 'feat/gitdir-env', []);
      },
      TIMEOUT_MS,
    );

    test(
      'a detached HEAD outside origin/main',
      () => {
        const wt = `${main}-worktrees/detached-ahead`;
        sh(['git', 'fetch', '-q', 'origin'], main);
        sh(
          ['git', 'worktree', 'add', '-q', '--detach', wt, 'origin/main'],
          main,
        );
        commit(wt, 'ahead.md');
        const head = sh(['git', 'rev-parse', '--short=7', 'HEAD'], wt);
        expect(clean(['detached-ahead', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: detached HEAD ${head} is not merged into origin/main\n`,
        });
        expect(existsSync(wt)).toBe(true);
        expect(worktreeList()).toContain(wt);
        expect(readFileSync(join(wt, 'ahead.md'), 'utf8')).toBe('ahead.md');
      },
      TIMEOUT_MS,
    );

    test(
      'a change made after the status check: git refuses the removal and the worktree moves back',
      () => {
        const wt = worktree('late', true);
        const late = join(wt, 'late-edit.md');
        const result = clean(['late', '--yes'], { FAKE_GH_WRITES: late });
        expect(result).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${trashed('late')}`,
            `[worktree-clean] run: git worktree remove ${trashed('late')}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/late (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: git worktree remove: fatal: '${trashed('late')}' contains modified or untracked files, use --force to delete it\n`,
        });
        expect(readFileSync(late, 'utf8')).toBe('late edit');
        expectUntouched(wt, 'feat/late', ['late.md']);
        expect(trashEntries()).toEqual([]);
      },
      TIMEOUT_MS,
    );

    test(
      'a late change moves back without querying the registration',
      () => {
        const wt = worktree('late-query', true);
        const late = join(wt, 'late-edit.md');
        const result = clean(
          ['late-query', '--yes'],
          withStubGit({
            FAKE_GH_WRITES: late,
            FAKE_GIT_LIST_FAILS_AFTER: late,
          }),
        );
        expect(result).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${trashed('late-query')}`,
            `[worktree-clean] run: git worktree remove ${trashed('late-query')}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/late-query (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: git worktree remove: fatal: '${trashed('late-query')}' contains modified or untracked files, use --force to delete it\n`,
        });
        expect(readFileSync(late, 'utf8')).toBe('late edit');
        expectUntouched(wt, 'feat/late-query', ['late-query.md']);
        expect(trashEntries()).toEqual([]);
      },
      TIMEOUT_MS,
    );

    test(
      'a folder that git cannot move to the trash',
      () => {
        const wt = worktree('unmovable', true);
        const dest = trashed('unmovable');
        expect(
          clean(
            ['unmovable', '--yes'],
            withStubGit({ FAKE_GIT_MOVE_FAILS: '1' }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${dest}`,
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/unmovable (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: [
            `[worktree-clean] failed: could not move ${wt} to ${dest}, so the worktree was not touched: fatal: failed to move '${wt}' to '${dest}': Permission denied`,
            `[worktree-clean] ${MOVE_HINT}`,
            '',
          ].join('\n'),
        });
        expectUntouched(wt, 'feat/unmovable', ['unmovable.md']);
        expect(trashEntries()).toEqual([]);
      },
      TIMEOUT_MS,
    );

    test(
      'a leftover in the trash that holds a registered worktree',
      () => {
        const wt = worktree('beside', true);
        const inner = `${inTrash('holder')}/inner`;
        sh(
          ['git', 'worktree', 'add', '-q', '--detach', inner, 'origin/main'],
          main,
        );
        try {
          expect(clean(['beside', '--yes'])).toEqual({
            exitCode: 1,
            stdout: '',
            stderr: `[worktree-clean] refused: ${inTrash('holder')} contains the worktree ${inner}\n`,
          });
          expectUntouched(wt, 'feat/beside', ['beside.md']);
          expect(existsSync(inner)).toBe(true);
        } finally {
          sh(['git', 'worktree', 'remove', '--force', inner], main);
          rmSync(inTrash('holder'), { recursive: true, force: true });
        }
      },
      TIMEOUT_MS,
    );

    test(
      'a tracked change',
      () => {
        const wt = worktree('dirty', true);
        writeFileSync(join(wt, 'dirty.md'), 'edited');
        expect(clean(['dirty', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: uncommitted changes in ${wt}: dirty.md\n`,
        });
        expect(readFileSync(join(wt, 'dirty.md'), 'utf8')).toBe('edited');
        expectUntouched(wt, 'feat/dirty', []);
      },
      TIMEOUT_MS,
    );

    test(
      'an untracked file, but not an ignored one',
      () => {
        const wt = worktree('untracked', true);
        writeFileSync(join(wt, '.gitignore'), 'ignored.txt\n');
        writeFileSync(join(wt, 'ignored.txt'), 'ignored.txt');
        writeFileSync(join(wt, 'new.txt'), 'new.txt');
        expect(clean(['untracked', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: [
            `[worktree-clean] refused: uncommitted changes in ${wt}: .gitignore, new.txt`,
            `[worktree-clean] refused: ignored files that exist only in ${wt} would be deleted: ignored.txt: move them out, or add --discard-ignored to delete them`,
            '',
          ].join('\n'),
        });
        expectUntouched(wt, 'feat/untracked', ['new.txt', 'ignored.txt']);
      },
      TIMEOUT_MS,
    );

    test(
      'the branch of an open pull request',
      () => {
        const wt = worktree('open', true);
        expect(
          clean(['open', '--yes'], { FAKE_OPEN_PRS: 'feat/open' }),
        ).toEqual({
          exitCode: 1,
          stdout: '',
          stderr:
            '[worktree-clean] refused: branch feat/open has an open pull request: #7\n',
        });
        expectUntouched(wt, 'feat/open', ['open.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'when gh cannot list the open pull requests',
      () => {
        const wt = worktree('nogh', true);
        expect(clean(['nogh', '--yes'], { FAKE_GH_FAILS: '1' })).toEqual({
          exitCode: 1,
          stdout: '',
          stderr:
            '[worktree-clean] refused: could not check the open pull requests of branch feat/nogh: gh: not logged in\n',
        });
        expectUntouched(wt, 'feat/nogh', ['nogh.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'the main checkout',
      () => {
        expect(clean([main, '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${main} is the main checkout\n`,
        });
        expectUntouched(main, 'main', ['readme.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'a worktree outside <main>-worktrees',
      () => {
        const outside = `${root.replaceAll('\\', '/')}/elsewhere`;
        sh(['git', 'worktree', 'add', '-q', '-b', 'feat/out', outside], main);
        commit(outside, 'out.md');
        expect(clean([outside, '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${outside} is outside ${main}-worktrees/\n`,
        });
        expectUntouched(outside, 'feat/out', ['out.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'a run from inside a worktree',
      () => {
        const wt = worktree('inside', true);
        expect(clean(['inside', '--yes'], {}, wt)).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: run it from the main checkout ${main}, not from ${wt}\n`,
        });
        expectUntouched(wt, 'feat/inside', ['inside.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'an unknown flag',
      () => {
        const wt = worktree('flag', true);
        expect(clean(['flag', '--yes', '--force'])).toEqual({
          exitCode: 2,
          stdout: '',
          stderr:
            '[worktree-clean] unknown option: --force\nusage: bun run worktree:clean <name> [--yes] [--discard-ignored]\n       bun run worktree:clean --stale-stacks [--yes]\n',
        });
        expectUntouched(wt, 'feat/flag', ['flag.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'a folder that is not a worktree',
      () => {
        const folder = `${main}-worktrees/plain`;
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'keep.txt'), 'keep.txt');
        expect(clean(['plain', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${folder} ${ONLY_COPY}\n`,
        });
        expect(readFileSync(join(folder, 'keep.txt'), 'utf8')).toBe('keep.txt');
      },
      TIMEOUT_MS,
    );

    test(
      'a folder whose registration is gone when this command did not start removing it',
      () => {
        const wt = worktree('recloned', true);
        writeFileSync(join(wt, 'work.md'), 'work.md');
        // What a re-cloned main checkout or a hand-deleted .git/worktrees
        // leaves: the .git file points to a registration that is gone.
        rmSync(join(main, '.git', 'worktrees', 'recloned'), {
          recursive: true,
          force: true,
        });
        const gitFile = readFileSync(join(wt, '.git'), 'utf8');
        expect(clean(['recloned', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${wt} ${ONLY_COPY}\n`,
        });
        expect(readFileSync(join(wt, 'work.md'), 'utf8')).toBe('work.md');
        expect(readFileSync(join(wt, 'recloned.md'), 'utf8')).toBe(
          'recloned.md',
        );
        expect(readFileSync(join(wt, '.git'), 'utf8')).toBe(gitFile);
        expect(worktreeList()).not.toContain(wt);
        expect(branches()).toContain('feat/recloned');
      },
      TIMEOUT_MS,
    );
  });

  test(
    'finishes deleting the folder when git drops the registration and fails',
    () => {
      const wt = worktree('stops', true);
      const dest = trashed('stops');
      expect(
        clean(
          ['stops', '--yes'],
          withStubGit({ FAKE_GIT_REMOVE_STOPS: 'unlocked' }),
        ),
      ).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] run: git worktree move ${wt} ${dest}`,
          `[worktree-clean] run: git worktree remove ${dest}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] run: git branch -D feat/stops (merged into origin/main)',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(worktreeList()).not.toContain(wt);
      expect(branches()).not.toContain('feat/stops');
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'deletes the branch when the folder stays locked, and the next run deletes the leftover',
    () => {
      const wt = worktree('locked', true);
      const dest = trashed('locked');
      const pidFile = join(root, 'lock-pid');
      try {
        expect(
          clean(
            ['locked', '--yes'],
            withStubGit({
              FAKE_GIT_REMOVE_STOPS: 'locked',
              FAKE_LOCK_PID: pidFile,
            }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${dest}`,
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/locked (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: [
            `[worktree-clean] failed: git worktree remove: error: failed to delete '${dest}': Permission denied`,
            `[worktree-clean] ${LOCKED_HINT}`,
            '',
          ].join('\n'),
        });
        expect(existsSync(wt)).toBe(false);
        expect(existsSync(dest)).toBe(true);
        expect(worktreeList()).not.toContain(wt);
        expect(worktreeList()).not.toContain(dest);
        expect(branches()).not.toContain('feat/locked');
      } finally {
        unlock(dest, pidFile);
      }
      const warning = `[worktree-clean] warning: ${dest} ${LEFTOVER}`;
      expect(clean(['locked'])).toEqual({
        exitCode: 0,
        stdout: [
          warning,
          `[worktree-clean] would run: delete the leftover folder ${dest}`,
          '[worktree-clean] would run: git worktree prune',
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(dest)).toBe(true);
      expect(clean(['locked', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          warning,
          `[worktree-clean] run: delete the leftover folder ${dest}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'deletes a leftover in the trash when the target is gone',
    () => {
      const leftover = inTrash('orphan');
      mkdirSync(join(leftover, 'sub'), { recursive: true });
      writeFileSync(join(leftover, 'sub', 'file.txt'), 'file.txt');
      expect(clean(['gone', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] warning: ${leftover} ${LEFTOVER}`,
          `[worktree-clean] run: delete the leftover folder ${leftover}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'refuses a gone target that is not a worktree when the trash is empty',
    () => {
      expect(clean(['never-existed', '--yes'])).toEqual({
        exitCode: 1,
        stdout: '',
        stderr: `[worktree-clean] refused: ${main}-worktrees/never-existed is not a worktree of this repository\n`,
      });
    },
    TIMEOUT_MS,
  );

  test(
    'a locked leftover warns and the named worktree is still removed',
    () => {
      const wt = worktree('past-lock', true);
      const leftover = inTrash('stuck');
      const pidFile = join(root, 'stuck-pid');
      mkdirSync(leftover, { recursive: true });
      try {
        lockFolder(leftover, pidFile);
        expect(clean(['past-lock', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            `[worktree-clean] warning: ${leftover} ${LEFTOVER}`,
            `[worktree-clean] run: delete the leftover folder ${leftover}`,
            `[worktree-clean] run: git worktree move ${wt} ${trashed('past-lock')}`,
            `[worktree-clean] run: git worktree remove ${trashed('past-lock')}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/past-lock (merged into origin/main)',
            `[worktree-clean] warning: could not delete the leftover ${leftover}: ${LOCKED_HINT}`,
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expect(existsSync(wt)).toBe(false);
        expect(worktreeList()).not.toContain(wt);
        expect(branches()).not.toContain('feat/past-lock');
        expect(trashEntries()).toEqual(['stuck']);
      } finally {
        unlock(leftover, pidFile);
        removeEventually(leftover);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'fails and keeps a named leftover in the trash that stays locked',
    () => {
      const leftover = inTrash('named-lock');
      const pidFile = join(root, 'named-lock-pid');
      mkdirSync(leftover, { recursive: true });
      try {
        lockFolder(leftover, pidFile);
        expect(clean([leftover, '--yes'])).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] warning: ${leftover} ${LEFTOVER}`,
            `[worktree-clean] run: delete the leftover folder ${leftover}`,
            '[worktree-clean] run: git worktree prune',
            `[worktree-clean] warning: could not delete the leftover ${leftover}: ${LOCKED_HINT}`,
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: could not delete ${leftover}\n`,
        });
        expect(existsSync(leftover)).toBe(true);
        expect(trashEntries()).toEqual(['named-lock']);
      } finally {
        unlock(leftover, pidFile);
        removeEventually(leftover);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'never adopts a nested worktree in the trash that shares the basename of the gone target',
    () => {
      const nested = (parent: string) => {
        const wt = `${main}-worktrees/${parent}/same`;
        sh(
          ['git', 'worktree', 'add', '-q', '-b', `feat/${parent}`, wt, 'main'],
          main,
        );
        commit(wt, `${parent}.md`);
        return wt;
      };
      const a = nested('nest-a');
      const b = nested('nest-b');
      const aTrashed = trashed('nest-a/same');
      mkdirSync(trash(), { recursive: true });
      sh(['git', 'worktree', 'move', a, aTrashed], main);
      sh(['git', 'worktree', 'remove', b], main);
      try {
        expect(clean([b, '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${b} is not a worktree of this repository\n`,
        });
        expectUntouched(aTrashed, 'feat/nest-a', ['nest-a.md']);
      } finally {
        if (worktreeList().includes(aTrashed))
          sh(['git', 'worktree', 'remove', '--force', aTrashed], main);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'refuses to move a worktree onto a destination that still exists',
    () => {
      const wt = worktree('taken', true);
      const dest = trashed('taken');
      const pidFile = join(root, 'taken-pid');
      mkdirSync(dest, { recursive: true });
      try {
        lockFolder(dest, pidFile);
        expect(clean(['taken', '--yes'])).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] warning: ${dest} ${LEFTOVER}`,
            `[worktree-clean] run: delete the leftover folder ${dest}`,
            `[worktree-clean] run: git worktree move ${wt} ${dest}`,
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/taken (merged into origin/main)',
            `[worktree-clean] warning: could not delete the leftover ${dest}: ${LOCKED_HINT}`,
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: could not move ${wt} to ${dest}, so the worktree was not touched: ${dest} already exists\n`,
        });
        expectUntouched(wt, 'feat/taken', ['taken.md']);
        expect(worktreeList()).not.toContain(dest);
      } finally {
        unlock(dest, pidFile);
        removeEventually(dest);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'keeps a leftover that git registers through a junctioned trash',
    () => {
      expect(trashEntries()).toEqual([]);
      rmSync(trash(), { recursive: true, force: true });
      const realTrash = join(root, 'real-trash');
      mkdirSync(realTrash);
      symlinkSync(realTrash, trash(), 'junction');
      const wt = worktree('junctioned', true);
      const moved = inTrash('gg');
      try {
        sh(['git', 'worktree', 'move', wt, moved], main);
        writeFileSync(join(moved, 'dirty.txt'), 'dirty.txt');
        expect(clean(['gone-junction', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            `[worktree-clean] warning: ${moved} ${LEFTOVER}`,
            `[worktree-clean] run: delete the leftover folder ${moved}`,
            '[worktree-clean] run: git worktree prune',
            `[worktree-clean] warning: ${moved} is now a registered worktree or contains one, so it was kept`,
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expect(readFileSync(join(moved, 'dirty.txt'), 'utf8')).toBe(
          'dirty.txt',
        );
        expect(branches()).toContain('feat/junctioned');
      } finally {
        sh(['git', 'worktree', 'remove', '--force', moved], main);
        rmSync(trash(), { recursive: true, force: true });
        rmSync(realTrash, { recursive: true, force: true });
      }
    },
    TIMEOUT_MS,
  );

  test(
    'keeps the leftovers when git cannot list the worktrees just before deleting them',
    () => {
      const wt = worktree('relist', true);
      const leftover = inTrash('relist-old');
      const marker = join(root, 'relist-marker');
      mkdirSync(leftover, { recursive: true });
      try {
        expect(
          clean(
            ['relist', '--yes'],
            withStubGit({
              FAKE_GH_WRITES: marker,
              FAKE_GIT_LIST_FAILS_AFTER: marker,
            }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] warning: ${leftover} ${LEFTOVER}`,
            `[worktree-clean] run: delete the leftover folder ${leftover}`,
            `[worktree-clean] run: git worktree move ${wt} ${trashed('relist')}`,
            `[worktree-clean] run: git worktree remove ${trashed('relist')}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/relist (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: could not list the worktrees before deleting the leftover ${leftover}, so it was kept: fatal: unable to read the worktree list\n`,
        });
        expect(existsSync(leftover)).toBe(true);
        expectUntouched(wt, 'feat/relist', ['relist.md']);
      } finally {
        rmSync(leftover, { recursive: true, force: true });
        rmSync(marker, { force: true });
      }
    },
    TIMEOUT_MS,
  );

  test(
    'keeps the leftovers when git cannot list the worktrees at the start',
    () => {
      const leftover = inTrash('kept-on-list');
      mkdirSync(leftover, { recursive: true });
      const marker = join(leftover, 'file.txt');
      writeFileSync(marker, 'file.txt');
      try {
        expect(
          clean(
            ['gone-list', '--yes'],
            withStubGit({ FAKE_GIT_LIST_FAILS_AFTER: marker }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: '[worktree-clean] refused: run it inside this repository\n',
        });
        expect(readFileSync(marker, 'utf8')).toBe('file.txt');
      } finally {
        rmSync(leftover, { recursive: true, force: true });
      }
    },
    TIMEOUT_MS,
  );

  test(
    'deletes a link in the trash without following it',
    () => {
      const target = join(root, 'link-target');
      mkdirSync(target);
      writeFileSync(join(target, 'keep.txt'), 'keep.txt');
      mkdirSync(trash(), { recursive: true });
      const link = inTrash('link');
      symlinkSync(target, link, 'junction');
      expect(clean(['gone-link', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] warning: ${link} ${LEFTOVER}`,
          `[worktree-clean] run: delete the leftover folder ${link}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(trashEntries()).toEqual([]);
      expect(readFileSync(join(target, 'keep.txt'), 'utf8')).toBe('keep.txt');
    },
    TIMEOUT_MS,
  );

  test(
    'continues a removal that stopped after the move when the worktree is named',
    () => {
      const wt = worktree('resume', true);
      const dest = trashed('resume');
      sh(['git', 'worktree', 'move', wt, dest], main);
      expect(clean(['resume', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] warning: ${wt} is gone: continuing a removal that stopped after moving it to ${dest}`,
          `[worktree-clean] run: git worktree remove ${dest}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] run: git branch -D feat/resume (merged into origin/main)',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(worktreeList()).not.toContain(dest);
      expect(branches()).not.toContain('feat/resume');
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'keeps the worktree in the trash when the move back fails',
    () => {
      const wt = worktree('back-fails', true);
      const dest = trashed('back-fails');
      try {
        expect(
          clean(
            ['back-fails', '--yes'],
            withStubGit({
              FAKE_GH_WRITES: join(wt, 'late-edit.md'),
              FAKE_GIT_MOVE_BACK_FAILS: '1',
            }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${dest}`,
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/back-fails (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: [
            `[worktree-clean] failed: git worktree remove: fatal: '${dest}' contains modified or untracked files, use --force to delete it`,
            `[worktree-clean] failed: could not move it back from ${dest}: fatal: failed to move '${dest}' to '${wt}': Permission denied`,
            `[worktree-clean] the worktree is now at ${dest}`,
            '',
          ].join('\n'),
        });
        expectUntouched(dest, 'feat/back-fails', ['back-fails.md']);
        expect(readFileSync(join(dest, 'late-edit.md'), 'utf8')).toBe(
          'late edit',
        );
      } finally {
        sh(['git', 'worktree', 'remove', '--force', dest], main);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'deletes nothing when git cannot list the worktrees after a failed move back',
    () => {
      const wt = worktree('back-list', true);
      const dest = trashed('back-list');
      try {
        expect(
          clean(
            ['back-list', '--yes'],
            withStubGit({
              FAKE_GH_WRITES: join(wt, 'late-edit.md'),
              FAKE_GIT_MOVE_BACK_FAILS: '1',
              FAKE_GIT_LIST_FAILS_AFTER: join(dest, 'late-edit.md'),
            }),
          ),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree move ${wt} ${dest}`,
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/back-list (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: [
            `[worktree-clean] failed: git worktree remove: fatal: '${dest}' contains modified or untracked files, use --force to delete it`,
            '[worktree-clean] failed: git worktree list: fatal: unable to read the worktree list',
            `[worktree-clean] the worktree is now at ${dest}`,
            '',
          ].join('\n'),
        });
        expectUntouched(dest, 'feat/back-list', ['back-list.md']);
        expect(readFileSync(join(dest, 'late-edit.md'), 'utf8')).toBe(
          'late edit',
        );
      } finally {
        sh(['git', 'worktree', 'remove', '--force', dest], main);
      }
    },
    TIMEOUT_MS,
  );

  test(
    'keeps a registered worktree in the trash, named by path, when a change comes late',
    () => {
      const wt = worktree('in-trash', true);
      const dest = trashed('in-trash');
      sh(['git', 'worktree', 'move', wt, dest], main);
      try {
        expect(
          clean([dest, '--yes'], {
            FAKE_GH_WRITES: join(dest, 'late-edit.md'),
          }),
        ).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree remove ${dest}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/in-trash (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: git worktree remove: fatal: '${dest}' contains modified or untracked files, use --force to delete it\n`,
        });
        expectUntouched(dest, 'feat/in-trash', ['in-trash.md']);
        expect(readFileSync(join(dest, 'late-edit.md'), 'utf8')).toBe(
          'late edit',
        );
      } finally {
        sh(['git', 'worktree', 'remove', '--force', dest], main);
      }
    },
    TIMEOUT_MS,
  );

  test.skipIf(process.platform !== 'win32')(
    'a name in another case removes the worktree on Windows',
    () => {
      const wt = worktree('casey', true);
      expect(clean(['CASEY', '--yes']).exitCode).toBe(0);
      expect(existsSync(wt)).toBe(false);
      expect(worktreeList()).not.toContain(wt);
      expect(branches()).not.toContain('feat/casey');
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test('--help prints the usage', () => {
    const result = clean(['--help']);
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toStartWith(
      'usage: bun run worktree:clean <name> [--yes] [--discard-ignored]\n',
    );
    expect(result.stdout).toContain('--discard-ignored');
    expect(result.stdout).toContain(
      '       bun run worktree:clean --stale-stacks [--yes]\n',
    );
    expect(result.stdout).toContain('supabase stack destroy');
    expect(result.stdout).toContain(
      'bun run db:reset rebuilds only what the migrations create',
    );
    expect(result.stdout).toContain('Rows added by hand are lost for good');
    expect(result.stdout).toContain(
      'Closing a tree force-closes all its child processes',
    );
  });

  test('--stale-stacks with a worktree name is a usage error', () => {
    expect(clean(['--stale-stacks', 'feature'])).toEqual({
      exitCode: 2,
      stdout: '',
      stderr: [
        '[worktree-clean] --stale-stacks takes no worktree name and no --discard-ignored',
        'usage: bun run worktree:clean <name> [--yes] [--discard-ignored]',
        '       bun run worktree:clean --stale-stacks [--yes]',
        '',
      ].join('\n'),
    });
  });

  describe('ignored files', () => {
    test(
      'refuses an .env.local edited only in the worktree, in the plan too, and keeps it',
      () => {
        const wt = worktree('env-edited', true);
        writeFileSync(mainEnv(), 'DUMMY=main\n');
        writeFileSync(join(wt, '.env.local'), 'DUMMY=edited\n');
        try {
          const refusal = {
            exitCode: 1,
            stdout: '',
            stderr: `[worktree-clean] refused: ${RISK(wt, '.env.local')}\n`,
          };
          expect(clean(['env-edited'])).toEqual(refusal);
          expect(clean(['env-edited', '--yes'])).toEqual(refusal);
          expect(readFileSync(join(wt, '.env.local'), 'utf8')).toBe(
            'DUMMY=edited\n',
          );
          expectUntouched(wt, 'feat/env-edited', ['env-edited.md']);
          expect(trashEntries()).toEqual([]);
        } finally {
          rmSync(mainEnv(), { force: true });
        }
      },
      TIMEOUT_MS,
    );

    test(
      'removes a worktree whose .env.local is identical to the main checkout',
      () => {
        const wt = worktree('env-same', true);
        writeFileSync(mainEnv(), 'DUMMY=same\n');
        writeFileSync(join(wt, '.env.local'), 'DUMMY=same\n');
        try {
          expect(clean(['env-same', '--yes'])).toEqual({
            exitCode: 0,
            stdout: [
              ...removed(wt, 'env-same'),
              '[worktree-clean] done',
              '',
            ].join('\n'),
            stderr: '',
          });
          expectRemoved(wt, 'env-same');
          expect(readFileSync(mainEnv(), 'utf8')).toBe('DUMMY=same\n');
        } finally {
          rmSync(mainEnv(), { force: true });
        }
      },
      TIMEOUT_MS,
    );

    test(
      'removes a worktree whose ignored files are all regenerable',
      () => {
        const wt = worktree('regenerable', true);
        for (const file of [
          'node_modules/x/index.js',
          '.turbo/cache.txt',
          'dist/out.js',
          'foo.log',
          '.codegraph/codegraph.db',
        ]) {
          mkdirSync(join(wt, file, '..'), { recursive: true });
          writeFileSync(join(wt, file), file);
        }
        expect(clean(['regenerable', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            ...removed(wt, 'regenerable'),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'regenerable');
      },
      TIMEOUT_MS,
    );

    test(
      'refuses the files of an unknown ignored folder one by one',
      () => {
        const wt = worktree('unknown-dir', true);
        mkdirSync(join(wt, 'unknown-cache', 'deep'), { recursive: true });
        writeFileSync(join(wt, 'unknown-cache', 'deep', 'a.txt'), 'a.txt');
        writeFileSync(join(wt, 'unknown-cache', 'b.txt'), 'b.txt');
        expect(clean(['unknown-dir', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${RISK(wt, 'unknown-cache/b.txt, unknown-cache/deep/a.txt')}\n`,
        });
        expect(
          readFileSync(join(wt, 'unknown-cache', 'deep', 'a.txt'), 'utf8'),
        ).toBe('a.txt');
        expectUntouched(wt, 'feat/unknown-dir', ['unknown-dir.md']);
      },
      TIMEOUT_MS,
    );

    test(
      '--discard-ignored warns and deletes the ignored files at risk',
      () => {
        const wt = worktree('discard', true);
        writeFileSync(join(wt, '.env.local'), 'DUMMY=only-here\n');
        const warning = `[worktree-clean] warning: deletes ignored files that exist only in ${wt}: .env.local`;
        expect(clean(['discard', '--discard-ignored'])).toEqual({
          exitCode: 0,
          stdout: [
            warning,
            ...removed(wt, 'discard', false),
            '[worktree-clean] plan only: add --yes to run it',
            '',
          ].join('\n'),
          stderr: '',
        });
        expect(readFileSync(join(wt, '.env.local'), 'utf8')).toBe(
          'DUMMY=only-here\n',
        );
        expect(clean(['discard', '--yes', '--discard-ignored'])).toEqual({
          exitCode: 0,
          stdout: [
            warning,
            ...removed(wt, 'discard'),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'discard');
      },
      TIMEOUT_MS,
    );

    test(
      'refuses when git cannot list the ignored files, and warns with --discard-ignored',
      () => {
        const wt = worktree('lsfiles', true);
        const outside = outsideFolder('lsfiles-outside');
        linkFolder(outside, join(wt, '.env-link'));
        const failing = withStubGit({ FAKE_GIT_LSFILES_FAILS: '1' });
        expect(clean(['lsfiles', '--yes'], failing)).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: could not list the ignored files of ${wt}: fatal: unable to list the ignored files: add --discard-ignored to delete them unchecked\n`,
        });
        expectUntouched(wt, 'feat/lsfiles', ['lsfiles.md']);
        expect(
          clean(['lsfiles', '--yes', '--discard-ignored'], failing),
        ).toEqual({
          exitCode: 0,
          stdout: [
            `[worktree-clean] warning: could not list the ignored files of ${wt}: fatal: unable to list the ignored files: they are deleted unchecked`,
            ...removedWithUnlinks(wt, 'lsfiles', ['.env-link']),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'lsfiles');
        keeps(outside);
      },
      TIMEOUT_MS,
    );

    test(
      'unlinks an ignored link before the removal and keeps its target',
      () => {
        const wt = worktree('ignored-link', true);
        const outside = join(root, 'link-outside');
        mkdirSync(outside, { recursive: true });
        writeFileSync(join(outside, 'keep.txt'), 'keep.txt');
        // A junction on Windows, a folder symlink elsewhere: git deletes the
        // files of the target of either one.
        symlinkSync(outside, join(wt, '.env-link'), 'junction');
        const unlink = `unlink ${trashed('ignored-link')}/.env-link (its target outside the worktree is kept)`;
        const [move, ...rest] = removed(wt, 'ignored-link', false);
        expect(clean(['ignored-link'])).toEqual({
          exitCode: 0,
          stdout: [
            move,
            `[worktree-clean] would run: ${unlink}`,
            ...rest,
            '[worktree-clean] plan only: add --yes to run it',
            '',
          ].join('\n'),
          stderr: '',
        });
        const [moveRun, ...restRun] = removed(wt, 'ignored-link');
        expect(clean(['ignored-link', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            moveRun,
            `[worktree-clean] run: ${unlink}`,
            ...restRun,
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'ignored-link');
        expect(readFileSync(join(outside, 'keep.txt'), 'utf8')).toBe(
          'keep.txt',
        );
      },
      TIMEOUT_MS,
    );

    test(
      'refuses the files of a lookalike of a regenerable folder',
      () => {
        const wt = worktree('lookalike', true);
        mkdirSync(join(wt, 'node_modules_backup'), { recursive: true });
        writeFileSync(join(wt, 'node_modules_backup', 'a.txt'), 'a.txt');
        expect(clean(['lookalike', '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${RISK(wt, 'node_modules_backup/a.txt')}\n`,
        });
        expectUntouched(wt, 'feat/lookalike', ['lookalike.md']);
      },
      TIMEOUT_MS,
    );

    test(
      'unlinks a link with a regenerable name and keeps its target',
      () => {
        const wt = worktree('regen-link', true);
        const outside = outsideFolder('regen-link-outside');
        linkFolder(outside, join(wt, 'debug.log'));
        expect(clean(['regen-link', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            ...removedWithUnlinks(wt, 'regen-link', ['debug.log']),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'regen-link');
        keeps(outside);
      },
      TIMEOUT_MS,
    );

    test(
      'checks the ignored files of a worktree left registered in the trash',
      () => {
        const wt = worktree('trash-env', true);
        const dest = trashDestination(main, wt);
        sh(['git', 'worktree', 'move', wt, dest], main);
        writeFileSync(join(dest, '.env.local'), 'DUMMY=only-in-trash\n');
        try {
          expect(clean(['trash-env', '--yes'])).toEqual({
            exitCode: 1,
            stdout: '',
            stderr: `[worktree-clean] refused: ${RISK(dest, '.env.local')}\n`,
          });
          expect(readFileSync(join(dest, '.env.local'), 'utf8')).toBe(
            'DUMMY=only-in-trash\n',
          );
          expect(worktreeList()).toContain(dest);
        } finally {
          sh(['git', 'worktree', 'remove', '--force', dest], main);
        }
      },
      TIMEOUT_MS,
    );

    test(
      'removes a worktree whose untracked folder holds only node_modules',
      () => {
        const wt = worktree('only-modules', true);
        mkdirSync(join(wt, 'packages', 'x', 'node_modules', 'y'), {
          recursive: true,
        });
        writeFileSync(
          join(wt, 'packages', 'x', 'node_modules', 'y', 'index.js'),
          'index.js',
        );
        expect(clean(['only-modules', '--yes'])).toEqual({
          exitCode: 0,
          stdout: [
            ...removed(wt, 'only-modules'),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'only-modules');
      },
      TIMEOUT_MS,
    );

    test(
      'unlinks a link inside an ignored folder accepted with --discard-ignored and keeps its target',
      () => {
        const wt = worktree('nested-link', true);
        const outside = outsideFolder('nested-link-outside');
        mkdirSync(join(wt, 'unknown-cache'), { recursive: true });
        writeFileSync(join(wt, 'unknown-cache', 'a.txt'), 'a.txt');
        linkFolder(outside, join(wt, 'unknown-cache', 'j'));
        expect(clean(['nested-link', '--yes', '--discard-ignored'])).toEqual({
          exitCode: 0,
          stdout: [
            `[worktree-clean] warning: deletes ignored files that exist only in ${wt}: unknown-cache/a.txt`,
            ...removedWithUnlinks(wt, 'nested-link', ['unknown-cache/j']),
            '[worktree-clean] done',
            '',
          ].join('\n'),
          stderr: '',
        });
        expectRemoved(wt, 'nested-link');
        keeps(outside);
      },
      TIMEOUT_MS,
    );

    test(
      'moves the worktree back when a link cannot be unlinked',
      () => {
        const wt = worktree('unlink-fails', true);
        const dest = trashed('unlink-fails');
        const outside = outsideFolder('unlink-fails-outside');
        linkFolder(outside, join(wt, '.env-link'));
        try {
          const result = clean(
            ['unlink-fails', '--yes'],
            withStubGit({ FAKE_GIT_REPLACE_LINK: '.env-link' }),
          );
          expect(result.exitCode).toBe(1);
          expect(result.stderr).toStartWith(
            `[worktree-clean] failed: could not unlink ${dest}/.env-link, so git worktree remove did not run: `,
          );
          expect(
            readFileSync(join(wt, '.env-link', 'precious.txt'), 'utf8'),
          ).toBe('precious.txt');
          expectUntouched(wt, 'feat/unlink-fails', ['unlink-fails.md']);
          expect(existsSync(dest)).toBe(false);
          keeps(outside);
        } finally {
          sh(['git', 'worktree', 'remove', '--force', wt], main);
        }
      },
      TIMEOUT_MS,
    );

    test(
      'restores the unlinked links when a late edit moves the worktree back',
      () => {
        const wt = worktree('relink', true);
        const dest = trashed('relink');
        const outside = outsideFolder('relink-outside');
        const link = join(wt, '.env-link');
        linkFolder(outside, link);
        const target = readlinkSync(link);
        try {
          expect(
            clean(['relink', '--yes'], {
              FAKE_GH_WRITES: join(wt, 'late-edit.md'),
            }),
          ).toEqual({
            exitCode: 1,
            stdout: [
              ...removedWithUnlinks(wt, 'relink', ['.env-link']),
              '',
            ].join('\n'),
            stderr: [
              `[worktree-clean] failed: git worktree remove: fatal: '${dest}' contains modified or untracked files, use --force to delete it`,
              `[worktree-clean] unlinked before the removal: .env-link (to ${target})`,
              `[worktree-clean] restored them in ${wt}`,
              '',
            ].join('\n'),
          });
          expectUntouched(wt, 'feat/relink', ['relink.md']);
          expect(readlinkSync(link)).toBe(target);
          keeps(link);
          keeps(outside);
        } finally {
          // Missing when the command did not restore it.
          try {
            unlinkSync(link);
          } catch {}
          sh(['git', 'worktree', 'remove', '--force', wt], main);
        }
      },
      TIMEOUT_MS,
    );
  });
});

/** What the command would have closed, from FAKE_KILL_LOG. */
const killed = (log: string) =>
  existsSync(log) ? readFileSync(log, 'utf8') : null;

const moveFailed = (wt: string, name: string) => [
  `[worktree-clean] failed: could not move ${wt} to ${trashed(name)}, so the worktree was not touched: fatal: failed to move '${wt}' to '${trashed(name)}': Permission denied`,
];

describe('worktree:clean closes what holds the folder', () => {
  // Gentle Shell (50) hosts a closed session, whose agent (100) and CodeGraph
  // server (101) still hold the folder, and the session that runs this
  // command (800, 900). In the shape PowerShell prints.
  const PROCESSES = [
    {
      ProcessId: 1,
      ParentProcessId: 0,
      Name: 'explorer.exe',
      CommandLine: 'explorer.exe',
    },
    {
      ProcessId: 50,
      ParentProcessId: 1,
      Name: 'gentle-shell.exe',
      CommandLine: 'gentle-shell.exe',
    },
    {
      ProcessId: 100,
      ParentProcessId: 50,
      Name: 'agent.exe',
      CommandLine: 'agent --session closed',
    },
    {
      ProcessId: 101,
      ParentProcessId: 100,
      Name: 'codegraph.exe',
      CommandLine: 'codegraph serve --mcp --path .',
    },
    {
      ProcessId: 800,
      ParentProcessId: 50,
      Name: 'agent.exe',
      CommandLine: 'agent --session open',
    },
    {
      ProcessId: 900,
      ParentProcessId: 800,
      Name: 'bun.exe',
      CommandLine: 'bun worktree-clean.ts',
    },
  ];
  const SELF = [900, 800, 50, 1];
  const CLOSE_AGENT = 'close 100 agent.exe: agent --session closed';
  const CLOSE_CODEGRAPH =
    'close 101 codegraph.exe: codegraph serve --mcp --path .';
  const OWN =
    'cannot close 900 bun.exe: it runs this command or is one of its ancestors';

  /** FAKE_LOCKS and FAKE_KILL_LOG for these lockers, in fresh files. */
  function fakeLocks(
    name: string,
    lockers: number[],
    killFails: number[] = [],
    more: Record<string, unknown> = {},
  ) {
    const locks = join(root, `${name}-locks.json`);
    writeFileSync(
      locks,
      JSON.stringify({
        lockers,
        processes: PROCESSES,
        selfAncestry: SELF,
        killFails,
        ...more,
      }),
    );
    const log = join(root, `${name}-kills.log`);
    return { env: { FAKE_LOCKS: locks, FAKE_KILL_LOG: log }, log };
  }

  test(
    'the plan lists the trees it would close if the move fails, and closes nothing',
    () => {
      const wt = worktree('lock-plan', true);
      const { env: locks, log } = fakeLocks('lock-plan', [101, 100]);
      expect(clean(['lock-plan'], locks)).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-plan', false),
          `[worktree-clean] would run: ${CLOSE_AGENT}`,
          `[worktree-clean] would run: ${CLOSE_CODEGRAPH}`,
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(killed(log)).toBeNull();
      expectUntouched(wt, 'feat/lock-plan', ['lock-plan.md']);
    },
    TIMEOUT_MS,
  );

  test(
    '--yes closes the highest locking ancestor when the move fails, then removes the worktree',
    () => {
      const wt = worktree('lock-kill', true);
      const { env: locks, log } = fakeLocks('lock-kill', [101, 100]);
      const marker = join(root, 'lock-kill-moved');
      expect(
        clean(
          ['lock-kill', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-kill'),
          `[worktree-clean] run: ${CLOSE_AGENT}`,
          `[worktree-clean] run: ${CLOSE_CODEGRAPH}`,
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(killed(log)).toBe('100\n');
      expectRemoved(wt, 'lock-kill');
    },
    TIMEOUT_MS,
  );

  test(
    'without File Locksmith the failed move is reported as before',
    () => {
      const wt = worktree('lock-notools', true);
      const marker = join(root, 'lock-notools-moved');
      expect(
        clean(
          ['lock-notools', '--yes'],
          withStubGit({ FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [...removed(wt, 'lock-notools'), ''].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-notools'),
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(clean(['lock-notools'])).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-notools', false),
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expectUntouched(wt, 'feat/lock-notools', ['lock-notools.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'a folder still locked after closing fails as before',
    () => {
      const wt = worktree('lock-still', true);
      const { env: locks, log } = fakeLocks('lock-still', [101, 100]);
      expect(
        clean(
          ['lock-still', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS: '1' }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [
          ...removed(wt, 'lock-still'),
          `[worktree-clean] run: ${CLOSE_AGENT}`,
          `[worktree-clean] run: ${CLOSE_CODEGRAPH}`,
          '',
        ].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-still'),
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBe('100\n');
      expectUntouched(wt, 'feat/lock-still', ['lock-still.md']);
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );

  test(
    'never closes the process that runs the command or its ancestors',
    () => {
      const wt = worktree('lock-own', true);
      const { env: locks, log } = fakeLocks('lock-own', [900]);
      expect(clean(['lock-own'], locks)).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-own', false),
          `[worktree-clean] warning: ${OWN}`,
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      const marker = join(root, 'lock-own-moved');
      expect(
        clean(
          ['lock-own', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [...removed(wt, 'lock-own'), ''].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-own'),
          `[worktree-clean] failed: ${OWN}`,
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBeNull();
      expectUntouched(wt, 'feat/lock-own', ['lock-own.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'a tree that taskkill cannot close is not retried',
    () => {
      const wt = worktree('lock-killfail', true);
      const { env: locks, log } = fakeLocks('lock-killfail', [100], [100]);
      const marker = join(root, 'lock-killfail-moved');
      expect(
        clean(
          ['lock-killfail', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [
          ...removed(wt, 'lock-killfail'),
          `[worktree-clean] run: ${CLOSE_AGENT}`,
          // Not a locker, but taskkill /T closes it with the agent.
          `[worktree-clean] run: ${CLOSE_CODEGRAPH}`,
          '[worktree-clean] warning: could not close 100 agent.exe: ERROR: fake taskkill failure',
          '',
        ].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-killfail'),
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBe('100\n');
      expectUntouched(wt, 'feat/lock-killfail', ['lock-killfail.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'prints every descendant that taskkill /T closes, locking or not, in the plan and with --yes',
    () => {
      const wt = worktree('lock-desc', true);
      const child = {
        ProcessId: 102,
        ParentProcessId: 100,
        Name: 'node.exe',
        CommandLine: 'node mcp-server.js',
      };
      const { env: locks, log } = fakeLocks('lock-desc', [101, 100], [], {
        processes: [...PROCESSES, child],
      });
      const closeChild = 'close 102 node.exe: node mcp-server.js';
      expect(clean(['lock-desc'], locks)).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-desc', false),
          `[worktree-clean] would run: ${CLOSE_AGENT}`,
          `[worktree-clean] would run: ${CLOSE_CODEGRAPH}`,
          `[worktree-clean] would run: ${closeChild}`,
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(killed(log)).toBeNull();
      const marker = join(root, 'lock-desc-moved');
      expect(
        clean(
          ['lock-desc', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-desc'),
          `[worktree-clean] run: ${CLOSE_AGENT}`,
          `[worktree-clean] run: ${CLOSE_CODEGRAPH}`,
          `[worktree-clean] run: ${closeChild}`,
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(killed(log)).toBe('100\n');
      expectRemoved(wt, 'lock-desc');
    },
    TIMEOUT_MS,
  );

  test(
    'a refused locker closes nothing, even the trees it could close',
    () => {
      const wt = worktree('lock-mixed', true);
      const { env: locks, log } = fakeLocks('lock-mixed', [900, 100]);
      // The plan lists nothing to close either, as --yes closes nothing.
      expect(clean(['lock-mixed'], locks)).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-mixed', false),
          `[worktree-clean] warning: ${OWN}`,
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      const marker = join(root, 'lock-mixed-moved');
      expect(
        clean(
          ['lock-mixed', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [...removed(wt, 'lock-mixed'), ''].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-mixed'),
          `[worktree-clean] failed: ${OWN}`,
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBeNull();
      expectUntouched(wt, 'feat/lock-mixed', ['lock-mixed.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'a move error that is not a lock closes nothing',
    () => {
      const wt = worktree('lock-other', true);
      const { env: locks, log } = fakeLocks('lock-other', [101, 100]);
      const error = `fatal: '${trashed('lock-other')}' already exists`;
      expect(
        clean(
          ['lock-other', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_ERROR: error }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [...removed(wt, 'lock-other'), ''].join('\n'),
        stderr: [
          `[worktree-clean] failed: could not move ${wt} to ${trashed('lock-other')}, so the worktree was not touched: ${error}`,
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBeNull();
      expectUntouched(wt, 'feat/lock-other', ['lock-other.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'a root that changed since the plan is not closed',
    () => {
      const wt = worktree('lock-changed', true);
      const { env: locks, log } = fakeLocks('lock-changed', [101, 100], [], {
        laterProcesses: PROCESSES.map((p) =>
          p.ProcessId === 100
            ? { ...p, CommandLine: 'agent --session new' }
            : p,
        ),
      });
      const marker = join(root, 'lock-changed-moved');
      expect(
        clean(
          ['lock-changed', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [
          ...removed(wt, 'lock-changed'),
          '[worktree-clean] warning: 100 agent.exe is gone or changed since the plan, so it was not closed',
          '',
        ].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-changed'),
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBeNull();
      expectUntouched(wt, 'feat/lock-changed', ['lock-changed.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'a process that survives taskkill is reported, and the move is not retried',
    () => {
      const wt = worktree('lock-survives', true);
      const { env: locks, log } = fakeLocks('lock-survives', [101, 100], [], {
        survivors: [101],
      });
      const marker = join(root, 'lock-survives-moved');
      expect(
        clean(
          ['lock-survives', '--yes'],
          withStubGit({ ...locks, FAKE_GIT_MOVE_FAILS_ONCE: marker }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: [
          ...removed(wt, 'lock-survives'),
          `[worktree-clean] run: ${CLOSE_AGENT}`,
          `[worktree-clean] run: ${CLOSE_CODEGRAPH}`,
          '[worktree-clean] warning: 101 codegraph.exe is still running after taskkill',
          '',
        ].join('\n'),
        stderr: [
          ...moveFailed(wt, 'lock-survives'),
          `[worktree-clean] ${MOVE_HINT}`,
          '',
        ].join('\n'),
      });
      expect(killed(log)).toBe('100\n');
      expectUntouched(wt, 'feat/lock-survives', ['lock-survives.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'on Windows without File Locksmith the plan says it cannot list the processes',
    () => {
      const wt = worktree('lock-missing', true);
      expect(clean(['lock-missing'], { FAKE_LOCKS: 'missing' })).toEqual({
        exitCode: 0,
        stdout: [
          ...removed(wt, 'lock-missing', false),
          '[worktree-clean] note: File Locksmith not found, so the plan cannot list the processes that hold the folder',
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expectUntouched(wt, 'feat/lock-missing', ['lock-missing.md']);
    },
    TIMEOUT_MS,
  );
});

describe('worktree:clean refuses when the link scan cannot finish', () => {
  test(
    'an ignored folder past the walk budget, even with --discard-ignored',
    () => {
      const wt = worktree('many', true);
      const cache = join(wt, 'unknown-cache');
      mkdirSync(cache, { recursive: true });
      for (let i = 0; i <= 2000; i++)
        writeFileSync(join(cache, `${i}.txt`), '');
      const note = (list: string) =>
        `could not check every link in ${wt} within 2000 entries: a link git follows during the removal can delete files outside the worktree; delete the ignored folders by hand (${list}) and run the command again`;
      expect(clean(['many', '--yes', '--discard-ignored'])).toEqual({
        exitCode: 1,
        stdout: '',
        stderr: `[worktree-clean] refused: ${note('unknown-cache/')}\n`,
      });
      expect(clean(['many', '--yes'])).toEqual({
        exitCode: 1,
        stdout: '',
        stderr: [
          `[worktree-clean] refused: ${RISK(wt, 'unknown-cache/')}`,
          `[worktree-clean] refused: ${note('unknown-cache/')}`,
          '',
        ].join('\n'),
      });
      expect(
        clean(
          ['many', '--yes', '--discard-ignored'],
          withStubGit({ FAKE_GIT_LSFILES_FAILS: '1' }),
        ),
      ).toEqual({
        exitCode: 1,
        stdout: '',
        stderr: [
          `[worktree-clean] refused: could not list the ignored files of ${wt}: fatal: unable to list the ignored files`,
          `[worktree-clean] refused: could not check every link in ${wt} within 2000 entries: a link git follows during the removal can delete files outside the worktree; fix the git error above and run the command again`,
          '',
        ].join('\n'),
      });
      expectUntouched(wt, 'feat/many', ['many.md']);
      expect(readdirSync(cache)).toHaveLength(2001);
    },
    TIMEOUT_MS,
  );
});

/** A path as the Supabase CLI prints it: with backslashes on Windows. */
const native = (path: string) =>
  process.platform === 'win32' ? path.replace(/\//g, '\\') : path;

interface ListedStack {
  id: string;
  project_root: string;
  branch_context?: string;
  owner?: string;
}

/** FAKE_STACKS with these stacks and a fresh FAKE_STACK_LOG. */
function fakeStacks(name: string, stacks: ListedStack[]) {
  const file = join(root, `${name}-stacks.json`);
  writeFileSync(file, JSON.stringify({ stacks }));
  const log = join(root, `${name}-stacks.log`);
  return { env: { FAKE_STACKS: file, FAKE_STACK_LOG: log }, file, log };
}

/** What the stub `supabase stack destroy` ran, or null when it never ran. */
const destroyedStacks = (log: string) =>
  existsSync(log) ? readFileSync(log, 'utf8') : null;

/** The ids of the stacks left in FAKE_STACKS, sorted. */
function stackIds(file: string) {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const stacks: unknown =
    typeof parsed === 'object' && parsed !== null
      ? Reflect.get(parsed, 'stacks')
      : null;
  if (!Array.isArray(stacks)) throw new Error(`${file} has no stacks`);
  return stacks
    .map((stack: unknown) =>
      typeof stack === 'object' && stack !== null
        ? String(Reflect.get(stack, 'id'))
        : '',
    )
    .toSorted();
}

/** Two stacks of the worktree, one of another worktree, one of another project. */
function worktreeWithStacks(name: string) {
  const wt = worktree(name, true);
  const other = worktree(`${name}-other`, true);
  const fake = fakeStacks(name, [
    {
      id: `${name}-a`,
      project_root: native(wt),
      branch_context: `refs/heads/feat/${name}`,
      owner: 'unreachable',
    },
    {
      id: `${name}-b`,
      project_root: native(wt),
      branch_context: 'refs/heads/feat/before',
      owner: 'unreachable',
    },
    {
      id: `${name}-c`,
      project_root: native(other),
      branch_context: `refs/heads/feat/${name}-other`,
      owner: 'reachable',
    },
    {
      id: `${name}-d`,
      project_root: native(join(root, 'elsewhere')),
      branch_context: 'refs/heads/main',
      owner: 'unreachable',
    },
  ]);
  return { wt, other, ...fake };
}

const destroySteps = (name: string, apply: boolean) => [
  `[worktree-clean] warning: destroys 2 Supabase stacks of ${main}-worktrees/${name} with their local data: rows added by hand are lost for good, and bun run db:reset rebuilds only what the migrations create`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: supabase stack destroy --stack ${name}-a --yes (branch feat/${name}, running)`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: supabase stack destroy --stack ${name}-b --yes (branch feat/before, stopped)`,
];

describe('worktree:clean destroys the Supabase stacks of the worktree', () => {
  test(
    'the plan lists the stacks of the worktree and touches none',
    () => {
      const { wt, env: stacks, file, log } = worktreeWithStacks('stk-plan');
      expect(
        clean(['stk-plan'], { ...stacks, FAKE_DOCKER_RUNNING: 'stk-plan-a' }),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...destroySteps('stk-plan', false),
          ...removed(wt, 'stk-plan', false),
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(destroyedStacks(log)).toBeNull();
      expect(stackIds(file)).toEqual([
        'stk-plan-a',
        'stk-plan-b',
        'stk-plan-c',
        'stk-plan-d',
      ]);
      expectUntouched(wt, 'feat/stk-plan', ['stk-plan.md']);
    },
    TIMEOUT_MS,
  );

  test(
    '--yes destroys exactly the stacks of the worktree before it moves the folder',
    () => {
      const {
        wt,
        other,
        env: stacks,
        file,
        log,
      } = worktreeWithStacks('stk-yes');
      expect(
        clean(['stk-yes', '--yes'], {
          ...stacks,
          FAKE_DOCKER_RUNNING: 'stk-yes-a',
        }),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...destroySteps('stk-yes', true),
          ...removed(wt, 'stk-yes'),
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(destroyedStacks(log)).toBe(
        [
          'stack destroy --stack stk-yes-a --yes (folder present)',
          'stack destroy --stack stk-yes-b --yes (folder present)',
          '',
        ].join('\n'),
      );
      expect(stackIds(file)).toEqual(['stk-yes-c', 'stk-yes-d']);
      expectRemoved(wt, 'stk-yes');
      expectUntouched(other, 'feat/stk-yes-other', ['stk-yes-other.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'refuses and changes nothing when the Supabase CLI or Docker does not answer',
    () => {
      const { wt, env: stacks, file, log } = worktreeWithStacks('stk-down');
      const refusal = (reason: string) => ({
        exitCode: 1,
        stdout: '',
        stderr: `[worktree-clean] refused: could not check the Supabase stacks of ${wt}: ${reason}\n`,
      });
      const cli = 'supabase stack list failed: failed to read the stacks';
      const docker =
        'Docker did not answer, so the stacks cannot be destroyed: error during connect: the Docker daemon is not running: start Docker and run the command again';
      for (const args of [['stk-down'], ['stk-down', '--yes']]) {
        expect(clean(args, { ...stacks, FAKE_SUPABASE_FAILS: '1' })).toEqual(
          refusal(cli),
        );
        expect(clean(args, { ...stacks, FAKE_DOCKER_FAILS: '1' })).toEqual(
          refusal(docker),
        );
      }
      expect(destroyedStacks(log)).toBeNull();
      expect(stackIds(file)).toHaveLength(4);
      expectUntouched(wt, 'feat/stk-down', ['stk-down.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'Docker is not needed when the worktree has no stack',
    () => {
      const wt = worktree('stk-none', true);
      expect(clean(['stk-none', '--yes'], { FAKE_DOCKER_FAILS: '1' })).toEqual({
        exitCode: 0,
        stdout: [...removed(wt, 'stk-none'), '[worktree-clean] done', ''].join(
          '\n',
        ),
        stderr: '',
      });
      expectRemoved(wt, 'stk-none');
    },
    TIMEOUT_MS,
  );

  test(
    'a stack that fails to go stops the run before the worktree is touched',
    () => {
      const { wt, env: stacks, file, log } = worktreeWithStacks('stk-fail');
      expect(
        clean(['stk-fail', '--yes'], {
          ...stacks,
          FAKE_DOCKER_RUNNING: 'stk-fail-a',
          FAKE_DESTROY_FAILS: 'stk-fail-b',
        }),
      ).toEqual({
        exitCode: 1,
        stdout: [
          ...destroySteps('stk-fail', true),
          ...removed(wt, 'stk-fail'),
          '',
        ].join('\n'),
        stderr:
          '[worktree-clean] failed: supabase stack destroy --stack stk-fail-b --yes: failed to destroy stk-fail-b, so the worktree was not touched\n',
      });
      expect(destroyedStacks(log)).toBe(
        [
          'stack destroy --stack stk-fail-a --yes (folder present)',
          'stack destroy --stack stk-fail-b --yes (folder present)',
          '',
        ].join('\n'),
      );
      expect(stackIds(file)).toEqual([
        'stk-fail-b',
        'stk-fail-c',
        'stk-fail-d',
      ]);
      expectUntouched(wt, 'feat/stk-fail', ['stk-fail.md']);
      expect(trashEntries()).toEqual([]);
    },
    TIMEOUT_MS,
  );
});

/**
 * The stacks of the main checkout, of a live worktree, of a deleted
 * worktree folder, of another project, and of a project nested in the
 * main checkout.
 */
function repositoryStacks(name: string) {
  const wt = worktree(name, false);
  const gone = `${main}-worktrees/${name}-gone`;
  const fake = fakeStacks(name, [
    {
      id: 'm1',
      project_root: native(main),
      branch_context: 'refs/heads/main',
      owner: 'unreachable',
    },
    {
      id: 'm2',
      project_root: native(main),
      branch_context: 'refs/heads/feat/old',
      owner: 'unreachable',
    },
    {
      id: 'w1',
      project_root: native(wt),
      branch_context: `refs/heads/feat/${name}`,
      owner: 'unreachable',
    },
    {
      id: 'w2',
      project_root: native(wt),
      branch_context: 'refs/heads/feat/before',
      owner: 'reachable',
    },
    {
      id: 'w3',
      project_root: native(wt),
      branch_context: 'refs/heads/feat/earlier',
      owner: 'unreachable',
    },
    {
      id: 'w4',
      project_root: native(wt),
      branch_context: 'refs/heads/feat/oldest',
      owner: 'unreachable',
    },
    {
      id: 'g1',
      project_root: native(gone),
      branch_context: `refs/heads/feat/${name}-gone`,
      owner: 'unreachable',
    },
    {
      id: 'o1',
      project_root: native(join(root, 'elsewhere')),
      branch_context: 'refs/heads/main',
      owner: 'unreachable',
    },
    {
      id: 'n1',
      project_root: native(join(main, 'nested')),
      branch_context: 'refs/heads/main',
      owner: 'unreachable',
    },
  ]);
  return { wt, gone, ...fake };
}

const keptStacks = (wt: string, name: string, mainRuns = false) => [
  `[worktree-clean] keep stack m1 (branch main, ${main}): its branch is checked out there, ${mainRuns ? 'running: stop it with supabase stack stop --stack m1 when you are done' : 'stopped'}`,
  `[worktree-clean] keep stack w1 (branch feat/${name}, ${wt}): its branch is checked out there, stopped`,
  `[worktree-clean] keep stack w2 (branch feat/before, ${wt}): running: stop it with supabase stack stop --stack w2, then run this command again`,
  `[worktree-clean] keep stack w3 (branch feat/earlier, ${wt}): running: stop it with supabase stack stop --stack w3, then run this command again`,
];

const staleSteps = (wt: string, gone: string, name: string, apply: boolean) => [
  '[worktree-clean] warning: destroys 3 Supabase stacks of this repository with their local data: rows added by hand are lost for good, and bun run db:reset rebuilds only what the migrations create',
  `[worktree-clean] ${apply ? 'run' : 'would run'}: supabase stack destroy --stack m2 --yes (branch feat/old, ${main}: its branch is no longer checked out there)`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: supabase stack destroy --stack w4 --yes (branch feat/oldest, ${wt}: its branch is no longer checked out there)`,
  `[worktree-clean] ${apply ? 'run' : 'would run'}: supabase stack destroy --stack g1 --yes (branch feat/${name}-gone, ${gone}: its folder no longer exists)`,
];

const staleRefusal = (reason: string) => ({
  exitCode: 1,
  stdout: '',
  stderr: `[worktree-clean] refused: could not check the Supabase stacks of this repository: ${reason}\n`,
});

describe('worktree:clean --stale-stacks', () => {
  test(
    'the plan keeps checked-out and running stacks with a reason, says whether a checked-out one runs, and lists the stale ones of this repository',
    () => {
      const {
        wt,
        gone,
        env: stacks,
        file,
        log,
      } = repositoryStacks('stale-plan');
      expect(
        clean(['--stale-stacks'], {
          ...stacks,
          FAKE_DOCKER_RUNNING: 'w3,m1',
        }),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...keptStacks(wt, 'stale-plan', true),
          ...staleSteps(wt, gone, 'stale-plan', false),
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(destroyedStacks(log)).toBeNull();
      expect(stackIds(file)).toHaveLength(9);
    },
    TIMEOUT_MS,
  );

  test(
    '--yes destroys only the stale stacks of this repository',
    () => {
      const {
        wt,
        gone,
        env: stacks,
        file,
        log,
      } = repositoryStacks('stale-yes');
      expect(
        clean(['--stale-stacks', '--yes'], {
          ...stacks,
          FAKE_DOCKER_RUNNING: 'w3',
        }),
      ).toEqual({
        exitCode: 0,
        stdout: [
          ...keptStacks(wt, 'stale-yes'),
          ...staleSteps(wt, gone, 'stale-yes', true),
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(destroyedStacks(log)).toBe(
        [
          'stack destroy --stack m2 --yes (folder present)',
          'stack destroy --stack w4 --yes (folder present)',
          'stack destroy --stack g1 --yes (folder gone)',
          '',
        ].join('\n'),
      );
      expect(stackIds(file)).toEqual(['m1', 'n1', 'o1', 'w1', 'w2', 'w3']);
      expectUntouched(wt, 'feat/stale-yes', ['stale-yes.md']);
    },
    TIMEOUT_MS,
  );

  test(
    'reports a stack that fails to go, destroys the others, and exits 1',
    () => {
      const { env: stacks, file, log } = repositoryStacks('stale-fail');
      const result = clean(['--stale-stacks', '--yes'], {
        ...stacks,
        FAKE_DESTROY_FAILS: 'm2',
      });
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toBe(
        '[worktree-clean] failed: supabase stack destroy --stack m2 --yes: failed to destroy m2\n',
      );
      expect(result.stdout).not.toContain('done');
      expect(destroyedStacks(log)).toContain('--stack g1');
      expect(stackIds(file)).toEqual(['m1', 'm2', 'n1', 'o1', 'w1', 'w2']);
    },
    TIMEOUT_MS,
  );

  test(
    'nothing stale: says so and destroys nothing',
    () => {
      const { env: stacks, log } = fakeStacks('stale-none', [
        {
          id: 'm1',
          project_root: native(main),
          branch_context: 'refs/heads/main',
          owner: 'unreachable',
        },
        {
          id: 'o1',
          project_root: native(join(root, 'elsewhere')),
          branch_context: 'refs/heads/feat/old',
          owner: 'unreachable',
        },
      ]);
      expect(clean(['--stale-stacks', '--yes'], stacks)).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] keep stack m1 (branch main, ${main}): its branch is checked out there, stopped`,
          '[worktree-clean] no stale Supabase stacks of this repository',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(destroyedStacks(log)).toBeNull();
    },
    TIMEOUT_MS,
  );

  test(
    'refuses and destroys nothing when the Supabase CLI or Docker does not answer',
    () => {
      const { env: stacks, file, log } = repositoryStacks('stale-down');
      for (const args of [['--stale-stacks'], ['--stale-stacks', '--yes']]) {
        expect(clean(args, { ...stacks, FAKE_SUPABASE_FAILS: '1' })).toEqual(
          staleRefusal('supabase stack list failed: failed to read the stacks'),
        );
        expect(clean(args, { ...stacks, FAKE_DOCKER_FAILS: '1' })).toEqual(
          staleRefusal(
            'Docker did not answer, so the stacks cannot be destroyed: error during connect: the Docker daemon is not running: start Docker and run the command again',
          ),
        );
      }
      expect(destroyedStacks(log)).toBeNull();
      expect(stackIds(file)).toHaveLength(9);
    },
    TIMEOUT_MS,
  );

  test(
    'runs only from the main checkout',
    () => {
      const { wt, env: stacks, log } = repositoryStacks('stale-inside');
      expect(clean(['--stale-stacks', '--yes'], stacks, wt)).toEqual({
        exitCode: 1,
        stdout: '',
        stderr: `[worktree-clean] refused: run it from the main checkout ${main}, not from ${wt}\n`,
      });
      expect(destroyedStacks(log)).toBeNull();
    },
    TIMEOUT_MS,
  );
});
