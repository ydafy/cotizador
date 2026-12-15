import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

import {
  classifyIgnored,
  parseArgs,
  parseWorktrees,
  planWorktreeClean,
  resolveTarget,
  trashDestination,
  trashDir,
} from './worktree-clean';
import type { CleanInput } from './worktree-clean';

const MAIN = 'C:/dev/cotizador';
const TARGET = 'C:/dev/cotizador-worktrees/feature';
const TRASH = 'C:/dev/cotizador-worktrees/.trash';
const DEST = trashDestination(MAIN, TARGET);
const LEFTOVER =
  'is left over from a removal that stopped halfway, after git checked it for uncommitted work';

describe('parseArgs', () => {
  test('a name plans, --yes applies', () => {
    expect(parseArgs(['feature'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: false,
      discardIgnored: false,
    });
    expect(parseArgs(['--yes', 'feature'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: true,
      discardIgnored: false,
    });
  });

  test('--discard-ignored accepts deleting the ignored files at risk', () => {
    expect(parseArgs(['feature', '--discard-ignored'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: false,
      discardIgnored: true,
    });
    expect(parseArgs(['--discard-ignored', '--yes', 'feature'])).toEqual({
      kind: 'run',
      target: 'feature',
      apply: true,
      discardIgnored: true,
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

const never = () => false;

describe('classifyIgnored', () => {
  test('skips regenerable output by folder, prefix and file name', () => {
    const regenerable = [
      'node_modules/',
      'apps/admin/node_modules/',
      'packages/x/node_modules/y/index.js',
      '.turbo/',
      'apps/admin/dist/',
      'coverage/',
      '.expo/',
      'apps/mobile/.expo-shared/',
      'web-build/',
      'test-results/',
      'playwright-report/',
      'blob-report/',
      '.codegraph/',
      '.atl/',
      '.husky/_/',
      'supabase/.branches/',
      'supabase/.temp/',
      'apps/mobile/android/',
      'apps/mobile/ios/',
      'tsconfig.tsbuildinfo',
      'apps/admin/tsconfig.app.tsbuildinfo',
      'foo.log',
      'logs/debug.log',
      '.DS_Store',
      'docs/Thumbs.db',
      'desktop.ini',
    ];
    expect(classifyIgnored(regenerable, never, never)).toEqual({
      atRisk: [],
      links: [],
    });
  });

  test('a lookalike of a regenerable name is at risk', () => {
    const lookalikes = [
      'node_modules_backup/',
      'distribution/',
      '.husky/hooks/',
      'supabase/.branches-old/',
      'apps/mobile/androidx/',
      'log/',
      'app.log.bak',
    ];
    expect(classifyIgnored(lookalikes, never, never)).toEqual({
      atRisk: lookalikes,
      links: [],
    });
  });

  test('links and files identical to the main checkout are not at risk, a folder always is', () => {
    const entries = [
      '.env.local',
      'apps/admin/.env.local',
      'link',
      'junction/',
      'node_modules/',
      'unknown-cache/',
      'notes.txt',
    ];
    const checked: string[] = [];
    const identical = (path: string) => {
      checked.push(path);
      return path === 'apps/admin/.env.local' || path === 'unknown-cache/';
    };
    const links = new Set(['link', 'junction', 'node_modules']);
    expect(
      classifyIgnored(entries, identical, (path) => links.has(path)),
    ).toEqual({
      atRisk: ['.env.local', 'unknown-cache/', 'notes.txt'],
      links: ['link', 'junction', 'node_modules'],
    });
    expect(checked).toEqual([
      '.env.local',
      'apps/admin/.env.local',
      'notes.txt',
    ]);
  });
});

test('trashDir is .trash under <main>-worktrees', () => {
  expect(trashDir(MAIN)).toBe(`${MAIN}-worktrees/.trash`);
  expect(trashDir(`${MAIN}/`)).toBe(`${MAIN}-worktrees/.trash`);
});

/** The documented hash: 8 hex chars of sha256 of the normalized relative path. */
const hash8 = (relative: string) =>
  createHash('sha256').update(relative).digest('hex').slice(0, 8);

describe('trashDestination', () => {
  test('names the entry <basename>-<hash of the path relative to <main>-worktrees>', () => {
    expect(trashDestination(MAIN, `${MAIN}-worktrees/nest/feature`)).toBe(
      `${TRASH}/feature-${hash8('nest/feature')}`,
    );
    expect(trashDestination(MAIN, TARGET)).toBe(
      `${TRASH}/feature-${hash8('feature')}`,
    );
  });

  test('two nested targets with the same basename get different entries', () => {
    const a = trashDestination(MAIN, `${MAIN}-worktrees/a/x`);
    const b = trashDestination(MAIN, `${MAIN}-worktrees/b/x`);
    expect(a).toBe(`${TRASH}/x-${hash8('a/x')}`);
    expect(b).toBe(`${TRASH}/x-${hash8('b/x')}`);
    expect(a).not.toBe(b);
  });

  test('case, slash direction and a trailing slash do not change the name', () => {
    const name = trashDestination(MAIN, `${MAIN}-worktrees/Nest/Feature`);
    expect(name).toBe(`${TRASH}/feature-${hash8('nest/feature')}`);
    expect(
      trashDestination(MAIN, 'C:\\dev\\cotizador-worktrees\\NEST\\feature\\'),
    ).toBe(name);
    expect(
      trashDestination(MAIN, 'c:/DEV/cotizador-worktrees/nest/feature'),
    ).toBe(name);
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
    leftovers: [],
    present: true,
    status: [],
    headMerged: true,
    branchMerged: true,
    openPullRequests: [],
    ignored: [],
    discardIgnored: false,
    links: [],
    ...overrides,
  };
}

const STEPS = [
  `git worktree move ${TARGET} ${DEST}`,
  `git worktree remove ${DEST}`,
  'git worktree prune',
  'git branch -D feat/x (merged into origin/main)',
];

describe('planWorktreeClean: ignored files', () => {
  test('ignored files at risk block, .env files first, at most 10 listed', () => {
    const ignored = [
      'a.txt',
      'b/',
      'apps/admin/.env.local',
      'c.txt',
      'd.txt',
      'e.txt',
      'f.txt',
      'g.txt',
      'h.txt',
      '.env',
      'i.txt',
      'j.txt',
    ];
    expect(planWorktreeClean(input({ ignored }))).toEqual({
      blockers: [
        `ignored files that exist only in ${TARGET} would be deleted: apps/admin/.env.local, .env, a.txt, b/, c.txt, d.txt, e.txt, f.txt, g.txt, h.txt (and 2 more): move them out, or add --discard-ignored to delete them`,
      ],
      warnings: [],
      steps: STEPS,
    });
  });

  test('--discard-ignored turns the blocker into a warning', () => {
    expect(
      planWorktreeClean(
        input({ ignored: ['.env.local', 'x/'], discardIgnored: true }),
      ),
    ).toEqual({
      blockers: [],
      warnings: [
        `deletes ignored files that exist only in ${TARGET}: .env.local, x/`,
      ],
      steps: STEPS,
    });
  });

  test('ignored files that git could not list block unless --discard-ignored', () => {
    expect(planWorktreeClean(input({ ignored: null }))).toEqual({
      blockers: [
        `could not list the ignored files of ${TARGET}: add --discard-ignored to delete them unchecked`,
      ],
      warnings: [],
      steps: STEPS,
    });
    expect(
      planWorktreeClean(input({ ignored: null, discardIgnored: true })),
    ).toEqual({
      blockers: [],
      warnings: [
        `could not list the ignored files of ${TARGET}, so they are deleted unchecked`,
      ],
      steps: STEPS,
    });
  });

  test('--discard-ignored without files at risk adds nothing', () => {
    expect(planWorktreeClean(input({ discardIgnored: true }))).toEqual({
      blockers: [],
      warnings: [],
      steps: STEPS,
    });
  });

  test('ignored links are unlinked after the move, before the removal', () => {
    expect(
      planWorktreeClean(input({ links: ['.env-link', 'apps/x/cache'] })).steps,
    ).toEqual([
      `git worktree move ${TARGET} ${DEST}`,
      `unlink ${DEST}/.env-link (its target outside the worktree is kept)`,
      `unlink ${DEST}/apps/x/cache (its target outside the worktree is kept)`,
      `git worktree remove ${DEST}`,
      'git worktree prune',
      'git branch -D feat/x (merged into origin/main)',
    ]);
  });

  test('a worktree resumed from the trash is named by its current path', () => {
    const plan = planWorktreeClean(
      input({
        worktrees: [
          input().worktrees[0]!,
          { path: DEST, head: 'bbb', branch: 'feat/x' },
        ],
        present: false,
        trashedPresent: true,
        ignored: ['.env.local'],
      }),
    );
    expect(plan.blockers).toEqual([
      `ignored files that exist only in ${DEST} would be deleted: .env.local: move them out, or add --discard-ignored to delete them`,
    ]);
  });
});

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
