import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { folderIdentity } from './worktree-clean';

// Runs the real command against a throwaway repository: a bare origin, a main
// clone named `repo`, and worktrees under `repo-worktrees`. A stub `gh` first
// on PATH answers `gh pr list` from FAKE_OPEN_PRS (comma-separated branches
// with an open pull request) or fails when FAKE_GH_FAILS is set. When
// FAKE_GH_WRITES names a file, it writes that file first, like an editor that
// saves during the checks. Tests that put `gitbin` first on PATH get a stub
// `git` that runs the real one, except `git worktree list` fails while the
// file named by FAKE_GIT_LIST_FAILS_AFTER exists, and `git worktree remove`
// stops halfway when FAKE_GIT_REMOVE_STOPS names a file: it writes there, as
// JSON, the markers that exist under .git/worktree-clean and their text, drops
// the registration and the `.git` file, keeps the rest and fails, like git on
// Windows when a file is locked. Nothing outside the temp folder is touched.

const SCRIPT = join(import.meta.dir, 'worktree-clean.ts');
const LEFTOVER =
  'is left over from a removal that stopped halfway: its registration is gone, so git cannot check it for uncommitted work';
const ONLY_COPY =
  'is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune';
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

/** The file the command writes before `git worktree remove`. */
const marker = (name: string) => join(main, '.git', 'worktree-clean', name);

/** The marker text: the folder path, then its identity. */
const markerText = (wt: string) => `${wt}\n${folderIdentity(wt)}\n`;

/** What a run leaves when it stopped after git dropped the registration. */
function stopHalfway(name: string, wt: string) {
  mkdirSync(join(main, '.git', 'worktree-clean'), { recursive: true });
  writeFileSync(marker(name), markerText(wt));
  rmSync(join(main, '.git', 'worktrees', name), {
    recursive: true,
    force: true,
  });
}

function expectUntouched(wt: string, branch: string, files: string[]) {
  expect(existsSync(wt)).toBe(true);
  expect(worktreeList()).toContain(wt);
  expect(branches()).toContain(branch);
  for (const file of files)
    expect(readFileSync(join(wt, file), 'utf8')).toBe(file);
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
  gitBin = join(root, 'gitbin');
  mkdirSync(gitBin);
  writeFileSync(
    join(gitBin, 'git.ts'),
    [
      "import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';",
      'const args = Bun.argv.slice(2);',
      'const marker = process.env.FAKE_GIT_LIST_FAILS_AFTER;',
      "if (marker && existsSync(marker) && args.includes('worktree') && args.includes('list')) {",
      "  console.error('fatal: unable to read the worktree list');",
      '  process.exit(128);',
      '}',
      "if (process.env.FAKE_GIT_REMOVE_STOPS && args.includes('worktree') && args.includes('remove')) {",
      '  const target = args.at(-1);',
      '  const gitFile = `${target}/.git`;',
      "  const admin = /^gitdir:\\s*(.+?)\\s*$/m.exec(readFileSync(gitFile, 'utf8'))?.[1] ?? '';",
      '  // The markers that exist when git starts the removal.',
      '  const markers = `${admin}/../../worktree-clean`;',
      '  const found = existsSync(markers) ? readdirSync(markers) : [];',
      "  writeFileSync(process.env.FAKE_GIT_REMOVE_STOPS, JSON.stringify(Object.fromEntries(found.map((name) => [name, readFileSync(`${markers}/${name}`, 'utf8')]))));",
      '  rmSync(admin, { recursive: true, force: true });',
      '  rmSync(gitFile);',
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
  };
  sh(['git', 'init', '-q', '--bare', '-b', 'main', 'origin.git'], root);
  sh(['git', 'clone', '-q', 'origin.git', 'repo'], root);
  commit(join(root, 'repo'), 'readme.md');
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
          `[worktree-clean] would run: git worktree remove ${wt}`,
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
          `[worktree-clean] run: git worktree remove ${wt}`,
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
      expect(existsSync(marker('merged'))).toBe(false);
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
          `[worktree-clean] run: git worktree remove ${wt}`,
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
          `[worktree-clean] run: git worktree remove ${wt}`,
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
      'a change made after the status check, when git refuses the removal',
      () => {
        const wt = worktree('late', true);
        const late = join(wt, 'late-edit.md');
        const result = clean(['late', '--yes'], { FAKE_GH_WRITES: late });
        expect(result).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree remove ${wt}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/late (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: `[worktree-clean] failed: git worktree remove: fatal: '${wt}' contains modified or untracked files, use --force to delete it\n`,
        });
        expect(readFileSync(late, 'utf8')).toBe('late edit');
        expectUntouched(wt, 'feat/late', ['late.md']);
        expect(existsSync(marker('late'))).toBe(false);
      },
      TIMEOUT_MS,
    );

    test(
      'a late change, when git refuses the removal and the registration query fails',
      () => {
        const wt = worktree('late-query', true);
        const late = join(wt, 'late-edit.md');
        const result = clean(['late-query', '--yes'], {
          FAKE_GH_WRITES: late,
          FAKE_GIT_LIST_FAILS_AFTER: late,
          [pathKey]: `${gitBin}${delimiter}${env[pathKey] ?? ''}`,
        });
        expect(result).toEqual({
          exitCode: 1,
          stdout: [
            `[worktree-clean] run: git worktree remove ${wt}`,
            '[worktree-clean] run: git worktree prune',
            '[worktree-clean] run: git branch -D feat/late-query (merged into origin/main)',
            '',
          ].join('\n'),
          stderr: [
            `[worktree-clean] failed: git worktree remove: fatal: '${wt}' contains modified or untracked files, use --force to delete it`,
            '[worktree-clean] failed: git worktree list: fatal: unable to read the worktree list',
            '',
          ].join('\n'),
        });
        expect(readFileSync(late, 'utf8')).toBe('late edit');
        expectUntouched(wt, 'feat/late-query', ['late-query.md']);
        expect(existsSync(marker('late-query'))).toBe(false);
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
          stderr: `[worktree-clean] refused: uncommitted changes in ${wt}: .gitignore, new.txt\n`,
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
            '[worktree-clean] unknown option: --force\nusage: bun run worktree:clean <name> [--yes]\n',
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

    test.each([
      ['without a .git file', false],
      ['with the .git file of the removed worktree', true],
    ])(
      'a new folder at the path of a leftover whose marker survived, %s',
      (_, keepGitFile) => {
        const name = keepGitFile ? 'replaced-git' : 'replaced';
        const wt = worktree(name, true);
        const gitFile = readFileSync(join(wt, '.git'), 'utf8');
        // A run stopped after git deleted the folder, before the marker went.
        stopHalfway(name, wt);
        rmSync(wt, { recursive: true, force: true });
        mkdirSync(wt);
        writeFileSync(join(wt, 'new-work.md'), 'new-work.md');
        if (keepGitFile) writeFileSync(join(wt, '.git'), gitFile);
        expect(clean([name, '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${wt} ${ONLY_COPY}\n`,
        });
        expect(readFileSync(join(wt, 'new-work.md'), 'utf8')).toBe(
          'new-work.md',
        );
        if (keepGitFile)
          expect(readFileSync(join(wt, '.git'), 'utf8')).toBe(gitFile);
        expect(existsSync(marker(name))).toBe(true);
      },
      TIMEOUT_MS,
    );
  });

  test(
    'finishes deleting the folder when git drops the registration and fails',
    () => {
      const wt = worktree('stops', true);
      const text = markerText(wt);
      const stopped = join(root, 'stopped');
      expect(
        clean(['stops', '--yes'], {
          FAKE_GIT_REMOVE_STOPS: stopped,
          [pathKey]: `${gitBin}${delimiter}${env[pathKey] ?? ''}`,
        }),
      ).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] run: git worktree remove ${wt}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] run: git branch -D feat/stops (merged into origin/main)',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      // The marker held the folder's identity when git started the removal.
      expect(JSON.parse(readFileSync(stopped, 'utf8')).stops).toBe(text);
      expect(existsSync(wt)).toBe(false);
      expect(worktreeList()).not.toContain(wt);
      expect(branches()).not.toContain('feat/stops');
      expect(existsSync(marker('stops'))).toBe(false);
    },
    TIMEOUT_MS,
  );

  test(
    'deletes a leftover folder that lost its .git file, by its marker',
    () => {
      const wt = worktree('no-git-file', true);
      stopHalfway('no-git-file', wt);
      rmSync(join(wt, '.git'));
      expect(clean(['no-git-file', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] warning: ${wt} ${LEFTOVER}`,
          `[worktree-clean] run: delete the leftover folder ${wt}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(existsSync(marker('no-git-file'))).toBe(false);
    },
    TIMEOUT_MS,
  );

  test(
    'deletes a leftover folder whose registration is gone, with a warning',
    () => {
      const wt = worktree('leftover', true);
      // What Windows leaves when git dropped the registration but a locked
      // file kept the folder.
      stopHalfway('leftover', wt);
      const warning = `[worktree-clean] warning: ${wt} ${LEFTOVER}`;
      expect(clean(['leftover'])).toEqual({
        exitCode: 0,
        stdout: [
          warning,
          `[worktree-clean] would run: delete the leftover folder ${wt}`,
          '[worktree-clean] would run: git worktree prune',
          '[worktree-clean] plan only: add --yes to run it',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(true);
      expect(existsSync(marker('leftover'))).toBe(true);
      expect(clean(['leftover', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          warning,
          `[worktree-clean] run: delete the leftover folder ${wt}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
      expect(existsSync(marker('leftover'))).toBe(false);
    },
    TIMEOUT_MS,
  );

  test(
    'deletes a leftover folder whose .git file holds a relative gitdir',
    () => {
      const wt = worktree('relative', true);
      stopHalfway('relative', wt);
      // What `git worktree add` writes with worktree.useRelativePaths.
      writeFileSync(
        join(wt, '.git'),
        'gitdir: ../../repo/.git/worktrees/relative\n',
      );
      expect(clean(['relative', '--yes'])).toEqual({
        exitCode: 0,
        stdout: [
          `[worktree-clean] warning: ${wt} ${LEFTOVER}`,
          `[worktree-clean] run: delete the leftover folder ${wt}`,
          '[worktree-clean] run: git worktree prune',
          '[worktree-clean] done',
          '',
        ].join('\n'),
        stderr: '',
      });
      expect(existsSync(wt)).toBe(false);
    },
    TIMEOUT_MS,
  );

  test('--help prints the usage', () => {
    const result = clean(['--help']);
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toStartWith(
      'usage: bun run worktree:clean <name> [--yes]\n',
    );
  });
});
