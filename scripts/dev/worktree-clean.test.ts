import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

import {
  ancestryOf,
  classifyIgnored,
  closeHoldersAndRetry,
  findLinks,
  inRepositoryScope,
  isLockError,
  markRunning,
  parseArgs,
  parseLocksmith,
  parseProcesses,
  parseStackList,
  parseWorktrees,
  planKills,
  planStaleStacks,
  planWorktreeClean,
  resolveTarget,
  trashDestination,
  trashDir,
  WALK_BUDGET,
} from './worktree-clean';
import type {
  CleanInput,
  LockTools,
  ProcessInfo,
  Stack,
} from './worktree-clean';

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

  test('--stale-stacks plans the stale stacks, --yes destroys them', () => {
    expect(parseArgs(['--stale-stacks'])).toEqual({
      kind: 'stale-stacks',
      apply: false,
    });
    expect(parseArgs(['--yes', '--stale-stacks'])).toEqual({
      kind: 'stale-stacks',
      apply: true,
    });
  });

  test('--stale-stacks takes no worktree name and no --discard-ignored', () => {
    const error = {
      kind: 'error' as const,
      message: '--stale-stacks takes no worktree name and no --discard-ignored',
    };
    expect(parseArgs(['--stale-stacks', 'feature'])).toEqual(error);
    expect(parseArgs(['--stale-stacks', '--discard-ignored'])).toEqual(error);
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

type Kind = 'dir' | 'file' | 'link';

/** The prefix of the paths inside a folder; '' is the top. */
const under = (path: string) => (path ? `${path}/` : '');

/**
 * A fake disk for classifyIgnored and findLinks: files and links by path
 * relative to the worktree; a folder is any prefix of them. Records the
 * paths it compares with the main checkout.
 */
function disk(
  files: string[],
  {
    links = [] as string[],
    identical = [] as string[],
    unreadable = [] as string[],
  } = {},
) {
  const all = [...files, ...links];
  const checked: string[] = [];
  const kind = (path: string): Kind | null => {
    if (links.includes(path)) return 'link';
    if (files.includes(path)) return 'file';
    return all.some((p) => p.startsWith(under(path))) ? 'dir' : null;
  };
  return {
    checked,
    fs: {
      kind,
      isIdenticalToMain: (path: string) => {
        checked.push(path);
        return identical.includes(path);
      },
      readdir: (path: string) =>
        unreadable.includes(path) || kind(path) !== 'dir'
          ? null
          : [
              ...new Set(
                all
                  .filter((p) => p.startsWith(under(path)))
                  .map((p) => p.slice(under(path).length).split('/')[0]!),
              ),
            ],
    },
  };
}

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
    expect(classifyIgnored(regenerable, disk([]).fs)).toEqual({
      atRisk: [],
      links: [],
      unscanned: [],
    });
  });

  test('a lookalike of a regenerable name is at risk', () => {
    const folders = [
      'node_modules_backup',
      'distribution',
      '.husky/hooks',
      'supabase/.branches-old',
      'apps/mobile/androidx',
      'log',
    ];
    const files = [...folders.map((f) => `${f}/a.txt`), 'app.log.bak'];
    expect(
      classifyIgnored(
        [...folders.map((f) => `${f}/`), 'app.log.bak'],
        disk(files).fs,
      ),
    ).toEqual({ atRisk: files, links: [], unscanned: [] });
  });

  test('a link is listed even under a regenerable name, and never compared', () => {
    const { fs, checked } = disk([], {
      links: ['link', 'junction', 'node_modules', 'debug.log'],
    });
    expect(
      classifyIgnored(['link', 'junction/', 'node_modules/', 'debug.log'], fs),
    ).toEqual({
      atRisk: [],
      links: ['link', 'junction', 'node_modules', 'debug.log'],
      unscanned: [],
    });
    expect(checked).toEqual([]);
  });

  test('files identical to the main checkout are not at risk', () => {
    const { fs, checked } = disk(
      ['.env.local', 'apps/admin/.env.local', 'notes.txt'],
      { identical: ['apps/admin/.env.local'] },
    );
    expect(
      classifyIgnored(['.env.local', 'apps/admin/.env.local', 'notes.txt'], fs),
    ).toEqual({
      atRisk: ['.env.local', 'notes.txt'],
      links: [],
      unscanned: [],
    });
    expect(checked).toEqual([
      '.env.local',
      'apps/admin/.env.local',
      'notes.txt',
    ]);
  });

  test('a folder is walked: its files at risk are listed one by one, in name order', () => {
    const { fs } = disk(
      [
        'unknown-cache/deep/a.txt',
        'unknown-cache/b.txt',
        'unknown-cache/same.txt',
        'unknown-cache/x.log',
        'unknown-cache/dist/out.js',
        'unknown-cache/node_modules/y/index.js',
        'unknown-cache/deep/tsconfig.tsbuildinfo',
      ],
      { identical: ['unknown-cache/same.txt'] },
    );
    expect(classifyIgnored(['unknown-cache/'], fs)).toEqual({
      atRisk: ['unknown-cache/b.txt', 'unknown-cache/deep/a.txt'],
      links: [],
      unscanned: [],
    });
  });

  test('a folder with nothing at risk inside disappears from the list', () => {
    const { fs } = disk([
      'packages/x/node_modules/y/index.js',
      'packages/z/.turbo/cache.txt',
    ]);
    expect(classifyIgnored(['packages/'], fs)).toEqual({
      atRisk: [],
      links: [],
      unscanned: [],
    });
  });

  test('regenerable prefixes match the full path inside a walked folder', () => {
    const { fs } = disk(['supabase/.temp/project-ref', 'supabase/keep.txt']);
    expect(classifyIgnored(['supabase/'], fs)).toEqual({
      atRisk: ['supabase/keep.txt'],
      links: [],
      unscanned: [],
    });
  });

  test('links inside a walked folder are collected, never followed', () => {
    const { fs } = disk(['unknown-cache/a.txt'], {
      links: ['unknown-cache/junction', 'unknown-cache/deep/node_modules'],
    });
    expect(classifyIgnored(['unknown-cache/'], fs)).toEqual({
      atRisk: ['unknown-cache/a.txt'],
      links: ['unknown-cache/deep/node_modules', 'unknown-cache/junction'],
      unscanned: [],
    });
  });

  test('a folder that cannot be read counts at risk as a whole, and its links unscanned', () => {
    const { fs } = disk(['locked/a.txt'], { unreadable: ['locked'] });
    expect(classifyIgnored(['locked/'], fs)).toEqual({
      atRisk: ['locked/'],
      links: [],
      unscanned: ['locked/'],
    });
  });

  test('past the walk budget, the folders not fully walked count whole and the links found stay', () => {
    const { fs } = disk(
      ['a/1.txt', 'b/1.txt', 'b/2.txt', 'b/3.txt', 'c/1.txt'],
      { links: ['b/0-link'] },
    );
    expect(classifyIgnored(['a/', 'b/', 'c/'], fs, 3)).toEqual({
      atRisk: ['a/1.txt', 'b/', 'c/'],
      links: ['b/0-link'],
      unscanned: ['b/', 'c/'],
    });
  });

  test('the default walk budget is 2,000 entries across all folders', () => {
    expect(WALK_BUDGET).toBe(2000);
    const files = Array.from({ length: 2000 }, (_, i) => `big/${i}.txt`);
    expect(classifyIgnored(['big/'], disk(files).fs).atRisk).toHaveLength(2000);
    expect(
      classifyIgnored(['big/', 'more/'], disk([...files, 'more/x.txt']).fs)
        .atRisk,
    ).toEqual([...files.toSorted(), 'more/']);
  });
});

describe('findLinks', () => {
  test('finds links from the top of the worktree, skipping .git and regenerable folders', () => {
    const { fs, checked } = disk(
      ['readme.md', 'apps/admin/src/main.ts', '.git/x/y'],
      {
        links: [
          '.env-link',
          'apps/admin/cache',
          '.git/x/link',
          'node_modules/.bin/tool',
          'debug.log',
        ],
      },
    );
    expect(findLinks(fs)).toEqual({
      links: ['.env-link', 'apps/admin/cache', 'debug.log'],
      truncated: false,
    });
    expect(checked).toEqual([]);
  });

  test('stops at the walk budget, keeps the links found and says it was truncated', () => {
    const { fs } = disk(['b/1.txt', 'b/2.txt', 'c/x.txt'], {
      links: ['a-link', 'c/link'],
    });
    expect(findLinks(fs, 3)).toEqual({ links: ['a-link'], truncated: true });
    expect(findLinks(fs, 7)).toEqual({
      links: ['a-link', 'c/link'],
      truncated: false,
    });
  });

  test('a folder it cannot read truncates the scan', () => {
    const { fs } = disk(['a/1.txt', 'b/link-holder.txt'], {
      links: ['b/link'],
      unreadable: ['b'],
    });
    expect(findLinks(fs)).toEqual({ links: [], truncated: true });
  });
});

test('trashDir is .trash under <main>-worktrees', () => {
  expect(trashDir(MAIN)).toBe(`${MAIN}-worktrees/.trash`);
  expect(trashDir(`${MAIN}/`)).toBe(`${MAIN}-worktrees/.trash`);
});

/** The documented hash: 8 hex chars of sha256 of the normalized relative path. */
const hash8 = (relative: string) =>
  createHash('sha256').update(relative).digest('hex').slice(0, 8);

/** The entry name of a trash destination. */
const entryName = (path: string) => path.slice(TRASH.length + 1);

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

  test('caps the basename at 64 characters; the hash of the full path keeps it unique', () => {
    const long = 'a'.repeat(255);
    const a = trashDestination(MAIN, `${MAIN}-worktrees/${long}`);
    const b = trashDestination(
      MAIN,
      `${MAIN}-worktrees/${long.slice(0, 254)}b`,
    );
    expect(entryName(a)).toBe(`${'a'.repeat(64)}-${hash8(long)}`);
    expect(entryName(a).length).toBeLessThanOrEqual(73);
    expect(entryName(b)).toBe(
      `${'a'.repeat(64)}-${hash8(`${long.slice(0, 254)}b`)}`,
    );
    expect(entryName(b).length).toBeLessThanOrEqual(73);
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
    unscanned: [],
    stacks: [],
    ...overrides,
  };
}

const STEPS = [
  `git worktree move ${TARGET} ${DEST}`,
  `git worktree remove ${DEST}`,
  'git worktree prune',
  'git branch -D feat/x (merged into origin/main)',
];

const UNSCANNED = (list: string) =>
  `could not check every link in ${TARGET} within ${WALK_BUDGET} entries: a link git follows during the removal can delete files outside the worktree; delete the ignored folders by hand (${list}) and run the command again`;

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

  test("ignored files that git could not list block unless --discard-ignored, with git's error", () => {
    const error = 'fatal: not a git repository';
    expect(planWorktreeClean(input({ ignored: error }))).toEqual({
      blockers: [
        `could not list the ignored files of ${TARGET}: fatal: not a git repository: add --discard-ignored to delete them unchecked`,
      ],
      warnings: [],
      steps: STEPS,
    });
    expect(
      planWorktreeClean(input({ ignored: error, discardIgnored: true })),
    ).toEqual({
      blockers: [],
      warnings: [
        `could not list the ignored files of ${TARGET}: fatal: not a git repository: they are deleted unchecked`,
      ],
      steps: STEPS,
    });
  });

  test('folders whose link scan did not finish block even with --discard-ignored', () => {
    expect(
      planWorktreeClean(
        input({
          ignored: ['.env.local', 'big/', 'locked/'],
          unscanned: ['big/', 'locked/'],
          discardIgnored: true,
        }),
      ).blockers,
    ).toEqual([UNSCANNED('big/, locked/')]);
  });

  test('without --discard-ignored, the link note follows the files at risk', () => {
    expect(
      planWorktreeClean(input({ ignored: ['big/'], unscanned: ['big/'] }))
        .blockers,
    ).toEqual([
      `ignored files that exist only in ${TARGET} would be deleted: big/: move them out, or add --discard-ignored to delete them`,
      UNSCANNED('big/'),
    ]);
  });

  test('when git could not list the ignored files and the scan from the top did not finish, it names git as the cause', () => {
    const error = 'fatal: not a git repository';
    const refusal = [
      `could not list the ignored files of ${TARGET}: fatal: not a git repository`,
      `could not check every link in ${TARGET} within ${WALK_BUDGET} entries: a link git follows during the removal can delete files outside the worktree; fix the git error above and run the command again`,
    ];
    expect(
      planWorktreeClean(
        input({ ignored: error, unscanned: [TARGET], discardIgnored: true }),
      ),
    ).toEqual({ blockers: refusal, warnings: [], steps: STEPS });
    expect(
      planWorktreeClean(input({ ignored: error, unscanned: [TARGET] }))
        .blockers,
    ).toEqual(refusal);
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

describe('parseLocksmith', () => {
  test('reads the PIDs of `FileLocksmithCLI.exe --json`', () => {
    // The shape FileLocksmithCLI.exe --json printed on 2026-12-15 for a
    // folder that a bun process had as its working folder.
    const held =
      '{"processes":[{"pid":12204,"name":"bun.exe","user":"estra","files":["C:\\\\Users\\\\estra\\\\AppData\\\\Local\\\\Temp\\\\fl-held-seggWD"]}]}\r\n';
    expect(parseLocksmith(held)).toEqual([12204]);
    expect(parseLocksmith('{"processes":[]}\r\n')).toEqual([]);
  });

  test('anything else is null', () => {
    expect(parseLocksmith('')).toBeNull();
    expect(parseLocksmith('not json')).toBeNull();
    expect(parseLocksmith('{"processes":{}}')).toBeNull();
    expect(parseLocksmith('{"processes":[{"pid":"12"}]}')).toBeNull();
  });

  test('a byte order mark or a processes field that is not a list is null', () => {
    expect(parseLocksmith('\uFEFF{"processes":[{"pid":12}]}')).toBeNull();
    expect(parseLocksmith('{"processes":"12"}')).toBeNull();
    expect(parseLocksmith('{"processes":null}')).toBeNull();
    expect(parseLocksmith('{"processes":12}')).toBeNull();
    expect(parseLocksmith('[{"pid":12}]')).toBeNull();
    expect(parseLocksmith('{}')).toBeNull();
  });
});

describe('parseProcesses', () => {
  test('reads the Win32_Process list that ConvertTo-Json prints', () => {
    const listed = JSON.stringify([
      {
        ProcessId: 0,
        ParentProcessId: 0,
        Name: 'System Idle Process',
        CommandLine: null,
      },
      {
        ProcessId: 32532,
        ParentProcessId: 17288,
        Name: 'bun.exe',
        CommandLine: 'bun.exe probe.ts',
      },
    ]);
    expect(parseProcesses(listed)).toEqual(
      new Map([
        [
          0,
          {
            pid: 0,
            parentPid: 0,
            name: 'System Idle Process',
            commandLine: '',
          },
        ],
        [
          32532,
          {
            pid: 32532,
            parentPid: 17288,
            name: 'bun.exe',
            commandLine: 'bun.exe probe.ts',
          },
        ],
      ]),
    );
  });

  test('one process comes as an object, not a list', () => {
    expect(
      parseProcesses(
        '{"ProcessId":7,"ParentProcessId":1,"Name":"a.exe","CommandLine":"a"}',
      ),
    ).toEqual(
      new Map([[7, { pid: 7, parentPid: 1, name: 'a.exe', commandLine: 'a' }]]),
    );
  });

  test('anything else is null', () => {
    expect(parseProcesses('')).toBeNull();
    expect(parseProcesses('[{"ProcessId":"x"}]')).toBeNull();
  });
});

/** A snapshot from [pid, parentPid, name] triples. */
const snapshot = (...list: [number, number, string][]) =>
  new Map<number, ProcessInfo>(
    list.map(([pid, parentPid, name]) => [
      pid,
      { pid, parentPid, name, commandLine: `${name} --run` },
    ]),
  );

describe('ancestryOf', () => {
  test('the process and every ancestor, up to a parent missing from the snapshot', () => {
    const processes = snapshot([1, 0, 'init'], [5, 1, 'shell'], [9, 5, 'bun']);
    expect(ancestryOf(9, processes)).toEqual(new Set([9, 5, 1, 0]));
  });

  test('stops at a cycle and at a parent missing from the snapshot', () => {
    expect(ancestryOf(0, snapshot([0, 0, 'idle']))).toEqual(new Set([0]));
    expect(ancestryOf(3, snapshot([3, 4, 'a'], [4, 3, 'b']))).toEqual(
      new Set([3, 4]),
    );
    expect(ancestryOf(9, snapshot([9, 77, 'bun']))).toEqual(new Set([9, 77]));
  });
});

describe('planKills', () => {
  // Gentle Shell (50) hosts every session: a closed one whose agent (100)
  // and its CodeGraph server (101) still hold the folder, and the session
  // that runs this command (800, 900).
  const processes = snapshot(
    [1, 0, 'explorer.exe'],
    [50, 1, 'gentle-shell.exe'],
    [100, 50, 'agent.exe'],
    [101, 100, 'codegraph.exe'],
    [102, 101, 'node.exe'],
    [800, 50, 'agent.exe'],
    [900, 800, 'bun.exe'],
    [200, 1, 'code.exe'],
    [300, 1, 'cmd.exe'],
    [301, 300, 'tsc.exe'],
  );
  const self = new Set([900, 800, 50, 1]);
  const info = (pid: number) => processes.get(pid)!;

  test('a chain where the agent and its CodeGraph server both lock: the agent is the root', () => {
    expect(planKills([101, 100], processes, self)).toEqual({
      trees: [{ root: info(100), descendants: [info(101), info(102)] }],
      refused: [],
    });
  });

  test('a parent that does not lock is never climbed', () => {
    expect(planKills([101], processes, self)).toEqual({
      trees: [{ root: info(101), descendants: [info(102)] }],
      refused: [],
    });
  });

  test('a locker under a root that a non-locking process links joins that root', () => {
    // 100 locks, 101 does not, 102 locks: taskkill /T on 100 closes 102 too.
    expect(planKills([102, 100], processes, self)).toEqual({
      trees: [{ root: info(100), descendants: [info(101), info(102)] }],
      refused: [],
    });
  });

  test('our own process or an ancestor that locks is refused', () => {
    expect(planKills([800], processes, self)).toEqual({
      trees: [],
      refused: [info(800)],
    });
    expect(planKills([900, 100], processes, self)).toEqual({
      trees: [{ root: info(100), descendants: [info(101), info(102)] }],
      refused: [info(900)],
    });
    // Gentle Shell itself locking: its tree holds this command.
    expect(planKills([50, 100], processes, self)).toEqual({
      trees: [],
      refused: [info(50), info(100)],
    });
  });

  test('a root whose tree holds this command is refused, even when the snapshot lacks it in our ancestry', () => {
    expect(planKills([800], processes, new Set([900]))).toEqual({
      trees: [],
      refused: [info(800)],
    });
  });

  test('two independent trees', () => {
    expect(planKills([200, 301, 300], processes, self)).toEqual({
      trees: [
        { root: info(200), descendants: [] },
        { root: info(300), descendants: [info(301)] },
      ],
      refused: [],
    });
  });

  test('a parent missing from the snapshot ends the climb', () => {
    const gone = snapshot([10, 4242, 'orphan.exe'], [11, 10, 'child.exe']);
    expect(planKills([11, 10], gone, new Set([900]))).toEqual({
      trees: [{ root: gone.get(10)!, descendants: [gone.get(11)!] }],
      refused: [],
    });
  });

  test('a locker missing from the snapshot is skipped', () => {
    expect(planKills([4242, 200], processes, self)).toEqual({
      trees: [{ root: info(200), descendants: [] }],
      refused: [],
    });
  });

  test('PID cycles end, with one root per cycle', () => {
    const loop = snapshot([20, 21, 'a.exe'], [21, 20, 'b.exe']);
    expect(planKills([20, 21], loop, new Set([900]))).toEqual({
      trees: [{ root: loop.get(20)!, descendants: [loop.get(21)!] }],
      refused: [],
    });
  });

  test('no lockers: nothing to close', () => {
    expect(planKills([], processes, self)).toEqual({ trees: [], refused: [] });
  });
});

describe('planKills: the verifier graph', () => {
  // Gentle Shell (10) hosts a closed session, whose agent (100) has a
  // CodeGraph server (101) that holds the folder and a child that does not
  // (102), and our session: bash (20), this command (900) and its child (901).
  const processes = snapshot(
    [1, 0, 'explorer.exe'],
    [10, 1, 'gentle-shell.exe'],
    [100, 10, 'agent.exe'],
    [101, 100, 'codegraph.exe'],
    [102, 100, 'node.exe'],
    [20, 10, 'bash.exe'],
    [900, 20, 'bun.exe'],
    [901, 900, 'powershell.exe'],
  );
  const self = ancestryOf(900, processes);
  const info = (pid: number) => processes.get(pid)!;

  test('one tree rooted at the agent lists its locking and non-locking descendants', () => {
    expect(planKills([101, 100], processes, self)).toEqual({
      trees: [{ root: info(100), descendants: [info(101), info(102)] }],
      refused: [],
    });
  });

  test('Gentle Shell holding the folder while it hosts us refuses the whole tree', () => {
    expect(planKills([10, 100, 101], processes, self)).toEqual({
      trees: [],
      refused: [info(10), info(100), info(101)],
    });
  });

  test('our child may be closed, our bash may not', () => {
    expect(planKills([901], processes, self)).toEqual({
      trees: [{ root: info(901), descendants: [] }],
      refused: [],
    });
    expect(planKills([20], processes, self)).toEqual({
      trees: [],
      refused: [info(20)],
    });
  });

  test('PIDs 0 and 4 are refused, and duplicates collapse', () => {
    const system = snapshot(
      [0, 0, 'System Idle Process'],
      [4, 0, 'System'],
      [300, 77, 'cmd.exe'],
    );
    expect(planKills([0], system, new Set([900]))).toEqual({
      trees: [],
      refused: [system.get(0)!],
    });
    expect(planKills([4, 4, 300, 300], system, new Set([900]))).toEqual({
      trees: [{ root: system.get(300)!, descendants: [] }],
      refused: [system.get(4)!],
    });
    expect(planKills([101, 101, 100, 100], processes, self)).toEqual({
      trees: [{ root: info(100), descendants: [info(101), info(102)] }],
      refused: [],
    });
  });
});

describe('isLockError', () => {
  test('the errors of a folder that a process holds, in any case', () => {
    for (const error of [
      "fatal: failed to move 'a' to 'b': Permission denied",
      'fatal: ACCESS IS DENIED.',
      'error: Device or resource busy',
      'The process cannot access the file because it is being used by another process.',
      'Sharing violation',
    ])
      expect(isLockError(error)).toBe(true);
  });

  test('any other error', () => {
    expect(isLockError("fatal: 'b' already exists")).toBe(false);
    expect(isLockError('fatal: not a working tree')).toBe(false);
    expect(isLockError('')).toBe(false);
  });
});

/** The line the command prints before it closes the process. */
const close = (p: ProcessInfo) =>
  `run: close ${p.pid} ${p.name}: ${p.commandLine}`;

describe('closeHoldersAndRetry', () => {
  const DIR = 'C:/dev/cotizador-worktrees/feature';
  const NOT_MOVED = `failed: could not move ${DIR}, so the worktree was not touched`;
  const LOCKED = `fatal: failed to move '${DIR}': Permission denied`;
  const HINT =
    'close terminals, editors and agent sessions in that folder, then run this command again';
  const processes = snapshot(
    [1, 0, 'explorer.exe'],
    [10, 1, 'gentle-shell.exe'],
    [100, 10, 'agent.exe'],
    [101, 100, 'codegraph.exe'],
    [102, 100, 'node.exe'],
    [20, 10, 'bash.exe'],
    [900, 20, 'bun.exe'],
    [200, 1, 'code.exe'],
  );
  const self = ancestryOf(900, processes);
  const info = (pid: number) => processes.get(pid)!;

  /**
   * Tools on a fake clock: sleep advances it. A PID in `exitsAt` exits at
   * that time once taskkill ran; every other one exits at once.
   */
  function fake(
    options: {
      lockers?: number[] | null;
      later?: Map<number, ProcessInfo> | null;
      exitsAt?: Record<number, number>;
      killFails?: number[];
    } = {},
  ) {
    let now = 0;
    let snapshots = 0;
    const calls = {
      findLockers: 0,
      killed: [] as number[],
      sleeps: [] as number[],
    };
    const tools: LockTools = {
      findLockers: () => {
        calls.findLockers += 1;
        return options.lockers === undefined ? [101, 100] : options.lockers;
      },
      missing: () => false,
      snapshot: () => {
        snapshots += 1;
        const current =
          snapshots > 1 && options.later !== undefined
            ? options.later
            : processes;
        return current === null
          ? null
          : { processes: current, selfAncestry: self };
      },
      killTree: (pid) => {
        calls.killed.push(pid);
        return options.killFails?.includes(pid) ? 'ERROR: denied' : null;
      },
      isAlive: (pid) => (options.exitsAt?.[pid] ?? 0) > now,
      now: () => now,
      sleep: (ms) => {
        calls.sleeps.push(ms);
        now += ms;
      },
    };
    return { tools, calls };
  }

  /** A move that fails `failures` times with `error`, then works. */
  function mover(failures: number, error = LOCKED) {
    const moves = { count: 0 };
    const move = () => {
      moves.count += 1;
      return moves.count <= failures
        ? { ok: false, err: error }
        : { ok: true, err: '' };
    };
    return { move, moves };
  }

  function run(
    tools: LockTools,
    move: () => { ok: boolean; err: string },
    error = LOCKED,
  ) {
    const said: string[] = [];
    const result = closeHoldersAndRetry({
      dir: DIR,
      notMoved: NOT_MOVED,
      error,
      tools,
      move,
      say: (text) => said.push(text),
    });
    return { result, said };
  }

  test('closes the tree, prints every process in it, waits for them, and moves', () => {
    const { tools, calls } = fake({ exitsAt: { 100: 300, 102: 1200 } });
    const { move, moves } = mover(0);
    expect(run(tools, move)).toEqual({
      result: null,
      said: [close(info(100)), close(info(101)), close(info(102))],
    });
    expect(calls.killed).toEqual([100]);
    expect(moves.count).toBe(1);
    // Polls until 102 exits at 1.2 seconds, then moves at once.
    expect(calls.sleeps.reduce((a, b) => a + b, 0)).toBe(1200);
  });

  test('an error that is not a lock closes nothing and never asks File Locksmith', () => {
    const { tools, calls } = fake();
    const { move, moves } = mover(0);
    const error = `fatal: '${DIR}-trash' already exists`;
    expect(run(tools, move, error)).toEqual({
      result: [`${NOT_MOVED}: ${error}`, HINT],
      said: [],
    });
    expect(calls).toEqual({ findLockers: 0, killed: [], sleeps: [] });
    expect(moves.count).toBe(0);
  });

  test('a refused locker closes nothing and retries nothing, even with a tree it could close', () => {
    const { tools, calls } = fake({ lockers: [900, 100] });
    const { move, moves } = mover(0);
    expect(run(tools, move)).toEqual({
      result: [
        `${NOT_MOVED}: ${LOCKED}`,
        'failed: cannot close 900 bun.exe: it runs this command or is one of its ancestors',
        HINT,
      ],
      said: [],
    });
    expect(calls.killed).toEqual([]);
    expect(moves.count).toBe(0);
  });

  test('a Windows system process is refused with its own reason', () => {
    const { tools, calls } = fake({ lockers: [4] });
    const system = snapshot([0, 0, 'System Idle Process'], [4, 0, 'System']);
    tools.snapshot = () => ({ processes: system, selfAncestry: self });
    const { move } = mover(0);
    expect(run(tools, move).result).toEqual([
      `${NOT_MOVED}: ${LOCKED}`,
      'failed: cannot close 4 System: it is a Windows system process',
      HINT,
    ]);
    expect(calls.killed).toEqual([]);
  });

  test('without File Locksmith it fails as before', () => {
    const { tools, calls } = fake({ lockers: null });
    const { move, moves } = mover(0);
    expect(run(tools, move)).toEqual({
      result: [`${NOT_MOVED}: ${LOCKED}`, HINT],
      said: [],
    });
    expect(calls.killed).toEqual([]);
    expect(moves.count).toBe(0);
  });

  test('a root whose name or command line changed since the plan, or that is gone, is skipped', () => {
    const renamed = new Map(processes);
    renamed.set(100, { ...info(100), commandLine: 'agent --session new' });
    const gone = new Map(processes);
    gone.delete(100);
    const otherName = new Map(processes);
    otherName.set(100, { ...info(100), name: 'other.exe' });
    for (const later of [renamed, gone, otherName]) {
      const { tools, calls } = fake({ later });
      const { move, moves } = mover(0);
      expect(run(tools, move)).toEqual({
        result: [`${NOT_MOVED}: ${LOCKED}`, HINT],
        said: [
          'warning: 100 agent.exe is gone or changed since the plan, so it was not closed',
        ],
      });
      expect(calls.killed).toEqual([]);
      expect(moves.count).toBe(0);
    }
  });

  test('a fresh snapshot that fails closes nothing', () => {
    const { tools, calls } = fake({ later: null });
    const { move } = mover(0);
    expect(run(tools, move).said).toEqual([
      'warning: could not list the processes again, so 100 agent.exe was not closed',
    ]);
    expect(calls.killed).toEqual([]);
  });

  test('a tree that now holds this command is not closed', () => {
    const adopted = new Map(processes);
    adopted.set(20, { ...info(20), parentPid: 100 });
    const { tools, calls } = fake({ later: adopted });
    const { move } = mover(0);
    expect(run(tools, move).said).toEqual([
      'warning: closing 100 agent.exe would close this command or one of its ancestors, so it was not closed',
    ]);
    expect(calls.killed).toEqual([]);
  });

  test('a process still running 5 seconds after taskkill is reported, and the tree does not count', () => {
    const { tools, calls } = fake({ exitsAt: { 101: 60_000 } });
    const { move, moves } = mover(0);
    expect(run(tools, move)).toEqual({
      result: [`${NOT_MOVED}: ${LOCKED}`, HINT],
      said: [
        close(info(100)),
        close(info(101)),
        close(info(102)),
        'warning: 101 codegraph.exe is still running after taskkill',
      ],
    });
    expect(calls.sleeps.reduce((a, b) => a + b, 0)).toBe(5000);
    expect(moves.count).toBe(0);
  });

  test('each tree gets its own 5 seconds, and one closed tree is enough to retry', () => {
    const { tools, calls } = fake({
      lockers: [100, 200],
      exitsAt: { 100: 60_000 },
    });
    const { move, moves } = mover(0);
    const { result, said } = run(tools, move);
    expect(result).toBeNull();
    expect(said).toEqual([
      close(info(100)),
      close(info(101)),
      close(info(102)),
      'warning: 100 agent.exe is still running after taskkill',
      close(info(200)),
    ]);
    expect(calls.killed).toEqual([100, 200]);
    expect(moves.count).toBe(1);
  });

  test('retries the move up to 3 times, 500 ms apart', () => {
    const { tools, calls } = fake();
    const twice = mover(2);
    expect(run(tools, twice.move).result).toBeNull();
    expect(twice.moves.count).toBe(3);
    expect(calls.sleeps).toEqual([500, 500]);

    const always = fake();
    const never = mover(9, 'fatal: still busy: Permission denied');
    expect(run(always.tools, never.move).result).toEqual([
      `${NOT_MOVED}: fatal: still busy: Permission denied`,
      HINT,
    ]);
    expect(never.moves.count).toBe(3);
    expect(always.calls.sleeps).toEqual([500, 500]);
  });

  test('a tree that taskkill cannot close is not waited for or retried', () => {
    const { tools, calls } = fake({ killFails: [100] });
    const { move, moves } = mover(0);
    expect(run(tools, move)).toEqual({
      result: [`${NOT_MOVED}: ${LOCKED}`, HINT],
      said: [
        close(info(100)),
        close(info(101)),
        close(info(102)),
        'warning: could not close 100 agent.exe: ERROR: denied',
      ],
    });
    expect(calls.sleeps).toEqual([]);
    expect(moves.count).toBe(0);
  });
});

const stack = (
  id: string,
  projectRoot: string,
  branch: string | null,
  running = false,
): Stack => ({ id, projectRoot, branch, running });

describe('parseStackList', () => {
  test('reads the stacks that `supabase stack list --output-format json` prints', () => {
    const json = JSON.stringify({
      stacks: [
        {
          id: 'a1',
          project_root: 'C:\\dev\\cotizador',
          branch_context: 'refs/heads/main',
          owner: 'reachable',
        },
        { id: 'b2', project_root: 'C:\\dev\\other', owner: 'unreachable' },
      ],
    });
    expect(parseStackList(json)).toEqual([
      stack('a1', 'C:\\dev\\cotizador', 'main', true),
      stack('b2', 'C:\\dev\\other', null),
    ]);
  });

  test('no stacks, as an empty list or null', () => {
    expect(parseStackList('{"stacks":[]}')).toEqual([]);
    expect(parseStackList('{"stacks":null}')).toEqual([]);
  });

  test('any other shape is null', () => {
    expect(parseStackList('not json')).toBeNull();
    expect(parseStackList('{}')).toBeNull();
    expect(parseStackList('{"stacks":[{"project_root":"C:/x"}]}')).toBeNull();
    expect(parseStackList('{"stacks":[{"id":"a1"}]}')).toBeNull();
  });
});

test('markRunning marks the stacks whose id docker ps lists', () => {
  expect(
    markRunning(
      [
        stack('a1', MAIN, 'main'),
        stack('b2', MAIN, 'feat/b', true),
        stack('c3', MAIN, 'feat/c'),
      ],
      '\nc3\nc3\nunrelated\n',
    ),
  ).toEqual([
    stack('a1', MAIN, 'main'),
    stack('b2', MAIN, 'feat/b', true),
    stack('c3', MAIN, 'feat/c', true),
  ]);
});

test('inRepositoryScope: the main checkout and the folders under <main>-worktrees only', () => {
  expect(inRepositoryScope('C:\\DEV\\cotizador\\', MAIN)).toBe(true);
  expect(inRepositoryScope(TARGET, MAIN)).toBe(true);
  expect(inRepositoryScope(`${TRASH}/old-12345678`, MAIN)).toBe(true);
  expect(inRepositoryScope(`${MAIN}-worktrees`, MAIN)).toBe(false);
  expect(inRepositoryScope(`${MAIN}/nested`, MAIN)).toBe(false);
  expect(inRepositoryScope(`${MAIN}-worktrees2/x`, MAIN)).toBe(false);
  expect(inRepositoryScope('C:/dev/other', MAIN)).toBe(false);
});

describe('planStaleStacks', () => {
  const GONE = 'C:/dev/cotizador-worktrees/gone';
  const DETACHED = 'C:/dev/cotizador-worktrees/detached';
  const worktrees = [
    { path: MAIN, head: 'aaa', branch: 'main' },
    { path: TARGET, head: 'bbb', branch: 'feat/x' },
    { path: DETACHED, head: 'ccc', branch: null },
    // git lists a deleted folder until it is pruned
    { path: GONE, head: 'ddd', branch: 'feat/gone' },
  ];
  const folderExists = (path: string) =>
    [MAIN, TARGET, DETACHED].some(
      (dir) => dir.toLowerCase() === path.replace(/\\/g, '/').toLowerCase(),
    );

  test('keeps checked-out and running stacks with a reason, and marks the rest of this repository stale', () => {
    const m1 = stack('m1', MAIN, 'main', true);
    const m2 = stack('m2', MAIN, 'feat/old');
    const w1 = stack('w1', 'C:\\DEV\\cotizador-worktrees\\feature', 'feat/x');
    const w2 = stack('w2', TARGET, 'feat/y', true);
    const w3 = stack('w3', TARGET, 'feat/z');
    const d1 = stack('d1', DETACHED, null);
    const g1 = stack('g1', GONE, 'feat/gone');
    const g2 = stack('g2', `${TRASH}/old-12345678`, 'feat/old');
    const stacks = [
      m1,
      m2,
      w1,
      w2,
      w3,
      d1,
      g1,
      g2,
      stack('o1', 'C:/dev/other', 'main'),
      stack('n1', `${MAIN}/nested`, 'main'),
    ];
    expect(
      planStaleStacks({ mainRoot: MAIN, worktrees, stacks, folderExists }),
    ).toEqual({
      kept: [
        {
          stack: m1,
          reason:
            'its branch is checked out there, running: stop it with supabase stack stop --stack m1 when you are done',
        },
        { stack: w1, reason: 'its branch is checked out there, stopped' },
        {
          stack: w2,
          reason:
            'running: stop it with supabase stack stop --stack w2, then run this command again',
        },
        { stack: d1, reason: 'its branch is checked out there, stopped' },
      ],
      stale: [
        {
          stack: m2,
          reason: 'its branch is no longer checked out there',
        },
        {
          stack: w3,
          reason: 'its branch is no longer checked out there',
        },
        { stack: g1, reason: 'its folder no longer exists' },
        { stack: g2, reason: 'its folder no longer exists' },
      ],
    });
  });

  test('a running stack whose folder is gone is kept', () => {
    const running = stack('g1', GONE, 'feat/gone', true);
    expect(
      planStaleStacks({
        mainRoot: MAIN,
        worktrees,
        stacks: [running],
        folderExists,
      }),
    ).toEqual({
      kept: [
        {
          stack: running,
          reason:
            'running: stop it with supabase stack stop --stack g1, then run this command again',
        },
      ],
      stale: [],
    });
  });
});

describe('planWorktreeClean: Supabase stacks', () => {
  const DATA = `destroys 2 Supabase stacks of ${TARGET} with their local data: rows added by hand are lost for good, and bun run db:reset rebuilds only what the migrations create`;
  const stacks = [
    stack('a1', TARGET, 'feat/x', true),
    stack('b2', TARGET, null),
  ];

  test('destroys the stacks of the worktree before it moves the worktree', () => {
    expect(planWorktreeClean(input({ stacks }))).toEqual({
      blockers: [],
      warnings: [DATA],
      steps: [
        'supabase stack destroy --stack a1 --yes (branch feat/x, running)',
        'supabase stack destroy --stack b2 --yes (no branch, stopped)',
        ...STEPS,
      ],
    });
  });

  test('one stack is named in the singular', () => {
    expect(
      planWorktreeClean(input({ stacks: [stack('a1', TARGET, 'feat/x')] }))
        .warnings,
    ).toEqual([
      `destroys 1 Supabase stack of ${TARGET} with its local data: rows added by hand are lost for good, and bun run db:reset rebuilds only what the migrations create`,
    ]);
  });

  test('a registered worktree that is gone still loses its stacks', () => {
    expect(planWorktreeClean(input({ present: false, stacks })).steps).toEqual([
      'supabase stack destroy --stack a1 --yes (branch feat/x, running)',
      'supabase stack destroy --stack b2 --yes (no branch, stopped)',
      'git worktree prune',
      'git branch -D feat/x (merged into origin/main)',
    ]);
  });

  test('stacks that could not be read block', () => {
    expect(
      planWorktreeClean(input({ stacks: 'supabase stack list failed: boom' }))
        .blockers,
    ).toEqual([
      `could not check the Supabase stacks of ${TARGET}: supabase stack list failed: boom`,
    ]);
  });
});
