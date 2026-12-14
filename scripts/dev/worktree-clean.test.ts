import { describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

import {
  leftoverAdminDir,
  markerPath,
  parseArgs,
  parseWorktrees,
  planWorktreeClean,
  resolveTarget,
} from './worktree-clean';
import type { CleanInput } from './worktree-clean';

const MAIN = 'C:/dev/cotizador';
const TARGET = 'C:/dev/cotizador-worktrees/feature';

describe('parseArgs', () => {
  test('a name plans, --yes applies', () => {
    expect(parseArgs(['feature'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: false,
    });
    expect(parseArgs(['--yes', 'feature'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: true,
    });
  });

  test('--help and -h ask for the usage', () => {
    expect(parseArgs(['--help'])).toEqual({ kind: 'help' });
    expect(parseArgs(['-h'])).toEqual({ kind: 'help' });
  });

  test('an unknown flag, no target or two targets are errors', () => {
    expect(parseArgs(['feature', '--force'])).toEqual({
      kind: 'error',
      message: 'unknown option: --force',
    });
    expect(parseArgs([])).toEqual({
      kind: 'error',
      message: 'name one worktree',
    });
    expect(parseArgs(['a', 'b'])).toEqual({
      kind: 'error',
      message: 'name one worktree',
    });
  });
});

test('parseWorktrees reads the porcelain list, detached HEAD included', () => {
  const porcelain = [
    `worktree ${MAIN}`,
    'HEAD aaa',
    'branch refs/heads/main',
    '',
    `worktree ${TARGET}`,
    'HEAD bbb',
    'branch refs/heads/feat/x',
    '',
    'worktree C:/dev/cotizador-worktrees/detached',
    'HEAD ccc',
    'detached',
    '',
  ].join('\n');
  expect(parseWorktrees(porcelain)).toEqual([
    { path: MAIN, head: 'aaa', branch: 'main' },
    { path: TARGET, head: 'bbb', branch: 'feat/x' },
    {
      path: 'C:/dev/cotizador-worktrees/detached',
      head: 'ccc',
      branch: null,
    },
  ]);
});

describe('resolveTarget', () => {
  test('a name lives under <main>-worktrees', () => {
    expect(resolveTarget('feature', MAIN, 'C:/anywhere')).toBe(TARGET);
  });

  test('a path resolves against the working directory, with forward slashes', () => {
    const cwd = join(tmpdir(), 'cotizador');
    expect(
      resolveTarget(
        `${join('..', 'cotizador-worktrees', 'feature')}${sep}`,
        MAIN,
        cwd,
      ),
    ).toBe(`${dirname(cwd).replace(/\\/g, '/')}/cotizador-worktrees/feature`);
  });

  test.skipIf(process.platform !== 'win32')(
    'a Windows path with backslashes resolves to forward slashes',
    () => {
      expect(
        resolveTarget('..\\cotizador-worktrees\\feature\\', MAIN, MAIN),
      ).toBe(TARGET);
    },
  );
});

describe('leftoverAdminDir', () => {
  const common = `${MAIN}/.git`;

  test('a gitdir one level under .git/worktrees is a registration', () => {
    expect(
      leftoverAdminDir(
        `gitdir: ${MAIN}/.git/worktrees/feature\n`,
        common,
        TARGET,
      ),
    ).toBe(`${MAIN}/.git/worktrees/feature`);
  });

  test('a relative gitdir resolves against the worktree folder', () => {
    expect(
      leftoverAdminDir(
        'gitdir: ../../cotizador/.git/worktrees/feature\n',
        common,
        TARGET,
      ),
    ).toBe(`${MAIN}/.git/worktrees/feature`);
    expect(
      leftoverAdminDir(
        'gitdir: ../../cotizador/.git/worktrees/../modules/x\n',
        common,
        TARGET,
      ),
    ).toBeNull();
  });

  test('any other gitdir is not, including one that climbs out', () => {
    expect(
      leftoverAdminDir('gitdir: C:/elsewhere/.git\n', common, TARGET),
    ).toBeNull();
    expect(
      leftoverAdminDir(
        `gitdir: ${MAIN}/.git/worktrees/../modules/x\n`,
        common,
        TARGET,
      ),
    ).toBeNull();
    expect(leftoverAdminDir('not a git file', common, TARGET)).toBeNull();
  });
});

describe('markerPath', () => {
  const common = `${MAIN}/.git`;

  test('one file per worktree under <git common dir>/worktree-clean', () => {
    expect(markerPath(common, MAIN, TARGET)).toBe(
      `${MAIN}/.git/worktree-clean/feature`,
    );
    // A nested folder gets a file, not a folder that would mark its parent.
    expect(markerPath(common, MAIN, `${MAIN}-worktrees/a/b`)).toBe(
      `${MAIN}/.git/worktree-clean/a%2Fb`,
    );
  });

  test('none for a folder outside <main>-worktrees', () => {
    expect(markerPath(common, MAIN, MAIN)).toBeNull();
    expect(markerPath(common, MAIN, `${MAIN}-worktrees`)).toBeNull();
  });
});

function input(overrides: Partial<CleanInput> = {}): CleanInput {
  return {
    target: TARGET,
    mainRoot: MAIN,
    currentRoot: MAIN,
    worktrees: [
      { path: MAIN, head: 'aaa', branch: 'main' },
      { path: TARGET, head: 'bbb', branch: 'feat/x' },
    ],
    leftover: false,
    present: true,
    status: [],
    headMerged: true,
    branchMerged: true,
    openPullRequests: [],
    ...overrides,
  };
}

describe('planWorktreeClean', () => {
  test('a clean merged worktree: remove, prune, delete the branch', () => {
    expect(planWorktreeClean(input())).toEqual({
      blockers: [],
      warnings: [],
      steps: [
        `git worktree remove ${TARGET}`,
        'git worktree prune',
        'git branch -D feat/x (merged into origin/main)',
      ],
    });
  });

  test('an unmerged branch is kept with a warning', () => {
    expect(
      planWorktreeClean(input({ headMerged: false, branchMerged: false })),
    ).toEqual({
      blockers: [],
      warnings: ['branch feat/x is not merged into origin/main: it is kept'],
      steps: [`git worktree remove ${TARGET}`, 'git worktree prune'],
    });
  });

  test('a detached HEAD outside origin/main is refused', () => {
    const plan = planWorktreeClean(
      input({
        worktrees: [
          { path: MAIN, head: 'aaa', branch: 'main' },
          { path: TARGET, head: '1234567890', branch: null },
        ],
        headMerged: false,
      }),
    );
    expect(plan.blockers).toEqual([
      'detached HEAD 1234567 is not merged into origin/main',
    ]);
  });

  test('uncommitted changes, open pull requests and unreadable state block', () => {
    expect(
      planWorktreeClean(
        input({ status: [' M a.ts', '?? b.ts'], openPullRequests: [7] }),
      ).blockers,
    ).toEqual([
      `uncommitted changes in ${TARGET}: a.ts, b.ts`,
      'branch feat/x has an open pull request: #7',
    ]);
    expect(
      planWorktreeClean(input({ status: null, openPullRequests: 'gh: boom' }))
        .blockers,
    ).toEqual([
      `could not read the git status of ${TARGET}`,
      'could not check the open pull requests of branch feat/x: gh: boom',
    ]);
  });

  test('the main checkout, a folder outside, an unknown folder', () => {
    expect(planWorktreeClean(input({ target: MAIN })).blockers).toEqual([
      `${MAIN} is the main checkout`,
    ]);
    expect(
      planWorktreeClean(input({ target: 'C:/dev/other/feature' })).blockers,
    ).toEqual([`C:/dev/other/feature is outside ${MAIN}-worktrees/`]);
    expect(
      planWorktreeClean(
        input({ worktrees: [input().worktrees[0]!], present: false }),
      ).blockers,
    ).toEqual([`${TARGET} is not a worktree of this repository`]);
  });

  test('an unregistered folder that this command did not start removing is refused', () => {
    expect(
      planWorktreeClean(input({ worktrees: [input().worktrees[0]!] })),
    ).toEqual({
      blockers: [
        `${TARGET} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
      ],
      warnings: [],
      steps: [],
    });
  });

  test('it runs only from the main checkout', () => {
    expect(planWorktreeClean(input({ currentRoot: TARGET })).blockers).toEqual([
      `run it from the main checkout ${MAIN}, not from ${TARGET}`,
    ]);
  });

  test('a leftover folder is deleted with a warning', () => {
    expect(
      planWorktreeClean(
        input({ worktrees: [input().worktrees[0]!], leftover: true }),
      ),
    ).toEqual({
      blockers: [],
      warnings: [
        `${TARGET} is left over from a removal that stopped halfway: its registration is gone, so git cannot check it for uncommitted work`,
      ],
      steps: [`delete the leftover folder ${TARGET}`, 'git worktree prune'],
    });
  });

  test('a leftover folder that holds a registered worktree is refused', () => {
    const nested = `${TARGET}/inner`;
    expect(
      planWorktreeClean(
        input({
          worktrees: [
            input().worktrees[0]!,
            { path: nested, head: 'c', branch: 'x' },
          ],
          leftover: true,
        }),
      ).blockers,
    ).toEqual([`${TARGET} contains the worktree ${nested}`]);
  });
});
