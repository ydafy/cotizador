import { describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

import {
  parseArgs,
  parseWorktrees,
  planWorktreeClean,
  resolveTarget,
  trashDir,
} from './worktree-clean';
import type { CleanInput } from './worktree-clean';

const MAIN = 'C:/dev/cotizador';
const TARGET = 'C:/dev/cotizador-worktrees/feature';
const TRASH = 'C:/dev/cotizador-worktrees/.trash';
const DEST = `${TRASH}/feature`;
const LEFTOVER =
  'is left over from a removal that stopped halfway, after git checked it for uncommitted work';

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

test('trashDir is .trash under <main>-worktrees', () => {
  expect(trashDir(MAIN)).toBe(`${MAIN}-worktrees/.trash`);
  expect(trashDir(`${MAIN}/`)).toBe(`${MAIN}-worktrees/.trash`);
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
    leftovers: [],
    present: true,
    status: [],
    headMerged: true,
    branchMerged: true,
    openPullRequests: [],
    ...overrides,
  };
}

describe('planWorktreeClean', () => {
  test('a clean merged worktree: move to the trash, remove, prune, delete the branch', () => {
    expect(planWorktreeClean(input())).toEqual({
      blockers: [],
      warnings: [],
      steps: [
        `git worktree move ${TARGET} ${DEST}`,
        `git worktree remove ${DEST}`,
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
      steps: [
        `git worktree move ${TARGET} ${DEST}`,
        `git worktree remove ${DEST}`,
        'git worktree prune',
      ],
    });
  });

  test('a registered worktree that is gone: prune only', () => {
    expect(planWorktreeClean(input({ present: false })).steps).toEqual([
      'git worktree prune',
      'git branch -D feat/x (merged into origin/main)',
    ]);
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

  test('leftovers in the trash are deleted with a warning before the target', () => {
    const old = `${TRASH}/old`;
    expect(planWorktreeClean(input({ leftovers: [old] }))).toEqual({
      blockers: [],
      warnings: [`${old} ${LEFTOVER}`],
      steps: [
        `delete the leftover folder ${old}`,
        `git worktree move ${TARGET} ${DEST}`,
        `git worktree remove ${DEST}`,
        'git worktree prune',
        'git branch -D feat/x (merged into origin/main)',
      ],
    });
  });

  test('a target that is gone and unregistered plans only the leftovers', () => {
    const old = `${TRASH}/old`;
    const gone = input({
      worktrees: [input().worktrees[0]!],
      present: false,
      leftovers: [old, DEST],
    });
    expect(planWorktreeClean(gone)).toEqual({
      blockers: [],
      warnings: [`${old} ${LEFTOVER}`, `${DEST} ${LEFTOVER}`],
      steps: [
        `delete the leftover folder ${old}`,
        `delete the leftover folder ${DEST}`,
        'git worktree prune',
      ],
    });
  });

  test('a leftover named as the target plans only the leftovers', () => {
    expect(
      planWorktreeClean(
        input({
          target: DEST,
          worktrees: [input().worktrees[0]!],
          leftovers: [DEST],
        }),
      ),
    ).toEqual({
      blockers: [],
      warnings: [`${DEST} ${LEFTOVER}`],
      steps: [`delete the leftover folder ${DEST}`, 'git worktree prune'],
    });
  });

  test('an unregistered folder outside the trash is refused even with leftovers', () => {
    expect(
      planWorktreeClean(
        input({
          worktrees: [input().worktrees[0]!],
          leftovers: [`${TRASH}/old`],
        }),
      ).blockers,
    ).toEqual([
      `${TARGET} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
    ]);
  });

  test('a leftover that holds a registered worktree is refused', () => {
    const holder = `${TRASH}/holder`;
    const nested = `${holder}/inner`;
    expect(
      planWorktreeClean(
        input({
          worktrees: [
            ...input().worktrees,
            { path: nested, head: 'c', branch: 'x' },
          ],
          leftovers: [holder],
        }),
      ),
    ).toEqual({
      blockers: [`${holder} contains the worktree ${nested}`],
      warnings: [],
      steps: [],
    });
  });

  test('a registered worktree at the destination is refused', () => {
    expect(
      planWorktreeClean(
        input({
          worktrees: [
            ...input().worktrees,
            { path: DEST, head: 'c', branch: 'y' },
          ],
        }),
      ).blockers,
    ).toEqual([`${DEST} is a registered worktree: remove it first`]);
  });

  test('a gone, unregistered target whose worktree is registered in the trash continues that removal', () => {
    const plan = planWorktreeClean(
      input({
        worktrees: [
          input().worktrees[0]!,
          { path: DEST, head: 'bbb', branch: 'feat/x' },
        ],
        present: false,
        trashedPresent: true,
        status: [' M a.ts'],
      }),
    );
    expect(plan).toEqual({
      blockers: [`uncommitted changes in ${DEST}: a.ts`],
      warnings: [
        `${TARGET} is gone: continuing a removal that stopped after moving it to ${DEST}`,
      ],
      steps: [
        `git worktree remove ${DEST}`,
        'git worktree prune',
        'git branch -D feat/x (merged into origin/main)',
      ],
    });
    expect(
      planWorktreeClean(
        input({
          worktrees: [
            input().worktrees[0]!,
            { path: DEST, head: 'bbb', branch: 'feat/x' },
          ],
          present: false,
          trashedPresent: false,
        }),
      ).steps,
    ).toEqual([
      'git worktree prune',
      'git branch -D feat/x (merged into origin/main)',
    ]);
  });

  test('a present, unregistered target is refused even when its name is registered in the trash', () => {
    expect(
      planWorktreeClean(
        input({
          worktrees: [
            input().worktrees[0]!,
            { path: DEST, head: 'bbb', branch: 'feat/x' },
          ],
          trashedPresent: true,
        }),
      ).blockers,
    ).toEqual([
      `${TARGET} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
    ]);
  });

  test('a registered worktree inside the trash is removed where it is', () => {
    expect(
      planWorktreeClean(
        input({
          target: DEST,
          worktrees: [
            input().worktrees[0]!,
            { path: DEST, head: 'bbb', branch: 'feat/x' },
          ],
        }),
      ).steps,
    ).toEqual([
      `git worktree remove ${DEST}`,
      'git worktree prune',
      'git branch -D feat/x (merged into origin/main)',
    ]);
  });
});
