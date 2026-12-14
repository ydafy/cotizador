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

// Runs the real command against a throwaway repository: a bare origin, a main
// clone named `repo`, and worktrees under `repo-worktrees`. A stub `gh` first
// on PATH answers `gh pr list` from FAKE_OPEN_PRS (comma-separated branches
// with an open pull request) or fails when FAKE_GH_FAILS is set. Nothing
// outside the temp folder is touched.

const SCRIPT = join(import.meta.dir, 'worktree-clean.ts');
// Every test spawns git several times: slow on Windows.
const TIMEOUT_MS = 30_000;

let root = '';
let main = '';
let env: Record<string, string> = {};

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
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !entry[0].toUpperCase().startsWith('GIT_'),
    ),
  );
  const pathKey =
    Object.keys(inherited).find((key) => key.toUpperCase() === 'PATH') ??
    'PATH';
  env = {
    ...inherited,
    [pathKey]: `${bin}${delimiter}${inherited[pathKey] ?? ''}`,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: gitConfig,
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
          `[worktree-clean] would run: git worktree remove --force ${wt}`,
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
          `[worktree-clean] run: git worktree remove --force ${wt}`,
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
          `[worktree-clean] run: git worktree remove --force ${wt}`,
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

  describe('refuses and changes nothing', () => {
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
        expect(existsSync(join(main, 'readme.md'))).toBe(true);
        expect(branches()).toContain('main');
      },
      TIMEOUT_MS,
    );

    test(
      'a worktree outside <main>-worktrees',
      () => {
        const outside = `${root.replaceAll('\\', '/')}/elsewhere`;
        sh(['git', 'worktree', 'add', '-q', '-b', 'feat/out', outside], main);
        expect(clean([outside, '--yes'])).toEqual({
          exitCode: 1,
          stdout: '',
          stderr: `[worktree-clean] refused: ${outside} is outside ${main}-worktrees/\n`,
        });
        expect(existsSync(outside)).toBe(true);
        expect(branches()).toContain('feat/out');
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
          stderr: `[worktree-clean] refused: ${folder} is not a worktree of this repository\n`,
        });
        expect(readFileSync(join(folder, 'keep.txt'), 'utf8')).toBe('keep.txt');
      },
      TIMEOUT_MS,
    );
  });

  test(
    'deletes a leftover folder whose registration is gone, with a warning',
    () => {
      const wt = worktree('leftover', true);
      // What Windows leaves when git dropped the registration but a locked
      // file kept the folder.
      rmSync(join(main, '.git', 'worktrees', 'leftover'), {
        recursive: true,
        force: true,
      });
      const warning = `[worktree-clean] warning: ${wt} is left over from a removal that stopped halfway: its registration is gone, so git cannot check it for uncommitted work`;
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
