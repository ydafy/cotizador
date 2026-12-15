// Removes a finished worktree under <main checkout>-worktrees/<name>: the
// folder, its registration, and its local branch when that branch is merged
// into origin/main. Run it from the main checkout. Without --yes it only
// prints the plan. See docs/worktrees.md.
//
//   bun run worktree:clean <name>          plan only
//   bun run worktree:clean <name> --yes    do it
//   add --discard-ignored                  also delete ignored files at risk
//
// It refuses uncommitted or untracked work, the branch of an open pull
// request, a detached HEAD outside origin/main, the main checkout, and a
// folder outside <main checkout>-worktrees/. It also refuses ignored files
// that exist only in the worktree, unless --discard-ignored: it skips
// regenerable output, links, and files byte-identical to the main checkout's
// copy, walks ignored folders file by file up to WALK_BUDGET entries, and
// prints only paths. Git follows an ignored link (a junction on Windows) and
// deletes its target's files, so the command unlinks such links before
// `git worktree remove`, and recreates them if it moves the worktree back. It first moves the worktree with
// `git worktree move` to <main checkout>-worktrees/.trash/<name>-<hash>, so a
// folder a process holds is refused before anything is deleted, then runs
// `git worktree remove` there. A folder in .trash/ that git dropped but could
// not delete is a leftover: every run deletes it, with a warning, and only
// warns when it cannot. A worktree still registered in .trash/ under the
// target's trash name is removed there when the target is gone. Every other
// folder without a registration is refused.
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

export const USAGE =
  'usage: bun run worktree:clean <name> [--yes] [--discard-ignored]';

const HELP = `${USAGE}

Removes the worktree <main checkout>-worktrees/<name> (a name, or a path to it),
prunes its registration, and deletes its local branch when the branch is merged
into origin/main (checked after git fetch). It moves the worktree to
<main checkout>-worktrees/.trash/ before removing it, so a folder that a
terminal, editor or agent session holds is refused before anything is deleted.
Folders left in .trash/ by a removal that stopped halfway are deleted on the
next run, and a worktree left registered there is removed when you name it
again. Without --yes it prints the plan. Run it from the main checkout.

It refuses to delete ignored files that exist only in the worktree, such as
a local environment file edited there, and lists their paths. It skips
regenerable output (node_modules, .turbo, dist, logs and the like), links,
and files byte-identical to the main checkout's copy, and checks ignored
folders file by file. --discard-ignored deletes them anyway, with a warning.
It unlinks ignored links before the removal, because git would delete the
files of their targets, and recreates them if it moves the worktree back.
See docs/worktrees.md.
`;

export interface Worktree {
  path: string;
  head: string;
  branch: string | null;
}

export interface CleanInput {
  /** Absolute target path with forward slashes */
  target: string;
  mainRoot: string;
  currentRoot: string;
  worktrees: Worktree[];
  /**
   * Entries under trashDir(mainRoot) that are not registered worktrees: what
   * a removal that stopped halfway left, after git checked it.
   */
  leftovers: string[];
  /** The folder exists on disk */
  present: boolean;
  /**
   * The folder at the target's place in the trash exists on disk. Read only
   * when the target is gone and unregistered and a worktree is registered
   * there: a removal that stopped after the move.
   */
  trashedPresent?: boolean;
  /** `git status --porcelain` lines, or null when git could not read them */
  status: string[] | null;
  headMerged: boolean;
  branchMerged: boolean;
  /** Open pull request numbers of the branch, or the error of gh */
  openPullRequests: number[] | string;
  /**
   * Ignored files and folders that exist only in the worktree, relative to
   * it; the error of git when it could not list them
   */
  ignored: string[] | string;
  /** --discard-ignored: delete the ignored files at risk */
  discardIgnored: boolean;
  /** Ignored links in the worktree, relative to it: unlinked before removal */
  links: string[];
}

export interface CleanPlan {
  blockers: string[];
  warnings: string[];
  steps: string[];
}

export type ParsedArgs =
  | { kind: 'run'; target: string; apply: boolean; discardIgnored: boolean }
  | { kind: 'help' }
  | { kind: 'error'; message: string };

export function parseArgs(args: string[]): ParsedArgs {
  let apply = false;
  let discardIgnored = false;
  const targets: string[] = [];
  for (const arg of args) {
    if (arg === '--help' || arg === '-h') return { kind: 'help' };
    if (arg === '--yes') apply = true;
    else if (arg === '--discard-ignored') discardIgnored = true;
    else if (arg.startsWith('-'))
      return { kind: 'error', message: `unknown option: ${arg}` };
    else targets.push(arg);
  }
  const [target] = targets;
  if (targets.length !== 1 || target === undefined)
    return { kind: 'error', message: 'name one worktree' };
  return { kind: 'run', target, apply, discardIgnored };
}

export function parseWorktrees(porcelain: string): Worktree[] {
  return porcelain
    .split(/\r?\n\r?\n/)
    .map((block) => block.split(/\r?\n/))
    .flatMap((lines) => {
      const first = lines[0];
      if (!first?.startsWith('worktree ')) return [];
      const branch = lines.find((line) => line.startsWith('branch '));
      return [
        {
          path: first.slice('worktree '.length).trim(),
          head: lines.find((line) => line.startsWith('HEAD '))?.slice(5) ?? '',
          branch: branch
            ? branch.slice('branch refs/heads/'.length).trim()
            : null,
        },
      ];
    });
}

const slashes = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '');
const normalize = (path: string) => slashes(path).toLowerCase();

/** Windows paths: slash direction, trailing slashes and case do not matter. */
const samePath = (a: string, b: string) => normalize(a) === normalize(b);
const isStrictlyInside = (path: string, dir: string) =>
  normalize(path).startsWith(`${normalize(dir)}/`);

/** A bare name lives under <main>-worktrees; anything else is a path. */
export function resolveTarget(arg: string, mainRoot: string, cwd: string) {
  if (/[\\/]/.test(arg) || arg === '.' || arg === '..')
    return slashes(resolve(cwd, arg));
  return `${slashes(mainRoot)}-worktrees/${arg}`;
}

/** Where the command moves a worktree before `git worktree remove`. */
export const trashDir = (mainRoot: string) =>
  `${slashes(mainRoot)}-worktrees/.trash`;

/**
 * The trash entry of a worktree: <basename>-<8 hex chars of the sha256 of
 * its path relative to <main>-worktrees, with forward slashes, lowercased>.
 * The basename part is capped at 64 characters. One bounded path component,
 * unique per target: nested worktrees that share
 * a basename never share an entry, so the resume path in worktreeToRemove
 * only matches the worktree that came from this exact target.
 */
export function trashDestination(mainRoot: string, path: string) {
  const full = normalize(path);
  const base = `${normalize(mainRoot)}-worktrees/`;
  const relative = full.startsWith(base) ? full.slice(base.length) : full;
  const hash = createHash('sha256').update(relative).digest('hex').slice(0, 8);
  // 64 + 1 + 8 characters stay far below the 255-character limit of a path
  // component; the hash covers the full path, so the name stays unique.
  const name = (relative.split('/').at(-1) ?? '').slice(0, 64);
  return `${trashDir(mainRoot)}/${name}-${hash}`;
}

export interface WorktreeToRemove {
  worktree: Worktree;
  /** Its folder exists on disk */
  present: boolean;
  /** It continues a removal that stopped after moving it to the trash */
  resumed: boolean;
}

/**
 * The registered worktree that a run removes: the target's, or, when the
 * target is gone and unregistered, the worktree registered at the target's
 * place in the trash. A run that stopped between the move and the removal
 * leaves it there.
 */
export function worktreeToRemove(
  input: Pick<
    CleanInput,
    'target' | 'mainRoot' | 'worktrees' | 'present' | 'trashedPresent'
  >,
): WorktreeToRemove | null {
  const own = input.worktrees.find((wt) => samePath(wt.path, input.target));
  if (own) return { worktree: own, present: input.present, resumed: false };
  if (input.present) return null;
  const dest = trashDestination(input.mainRoot, input.target);
  const trashed = input.worktrees.find((wt) => samePath(wt.path, dest));
  if (!trashed) return null;
  return {
    worktree: trashed,
    present: input.trashedPresent ?? false,
    resumed: true,
  };
}

/** Build, cache and tool folders that a command regenerates. */
const REGENERABLE_FOLDERS = new Set([
  'node_modules',
  '.turbo',
  'dist',
  'coverage',
  '.expo',
  '.expo-shared',
  'web-build',
  'test-results',
  'playwright-report',
  'blob-report',
  '.codegraph',
  '.atl',
]);
const REGENERABLE_PREFIXES = [
  '.husky/_/',
  'supabase/.branches/',
  'supabase/.temp/',
  'apps/mobile/android/',
  'apps/mobile/ios/',
];
const REGENERABLE_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);

function isRegenerable(entry: string) {
  const path = entry.replace(/\/+$/, '');
  const segments = path.split('/');
  const last = segments.at(-1) ?? '';
  return (
    segments.some((segment) => REGENERABLE_FOLDERS.has(segment)) ||
    REGENERABLE_PREFIXES.some((prefix) => `${path}/`.startsWith(prefix)) ||
    last.endsWith('.tsbuildinfo') ||
    last.endsWith('.log') ||
    REGENERABLE_FILES.has(last)
  );
}

/** Entries a walk reads at most, across all folders of one worktree. */
export const WALK_BUDGET = 2000;

/** The disk as the walk sees it, with paths relative to the worktree. */
export interface IgnoredFs {
  /** What lstat finds at the path, never following a link; null when unreadable */
  kind(path: string): 'dir' | 'file' | 'link' | null;
  /** The names in the folder, or null when it cannot be read; '' is the top */
  readdir(path: string): string[] | null;
  /** The file holds the same bytes as the main checkout's copy */
  isIdenticalToMain(path: string): boolean;
}

/**
 * Walks folders, in name order, under one budget shared by every walk:
 * collects the links it finds without following them, skips regenerable
 * output by its full path, and returns the files at risk, or null when the
 * folder could not be walked whole within the budget.
 */
function walker(fs: IgnoredFs, budget: number, skipGit: boolean) {
  let left = budget;
  const links: string[] = [];
  const walk = (dir: string): string[] | null => {
    if (left <= 0) return null;
    const names = fs.readdir(dir);
    if (names === null) return null;
    const found: string[] = [];
    for (const name of names.toSorted()) {
      if (skipGit && name === '.git') continue;
      if (left <= 0) return null;
      left -= 1;
      const path = dir ? `${dir}/${name}` : name;
      const kind = fs.kind(path);
      if (kind === 'link') links.push(path);
      else if (kind === 'dir') {
        if (isRegenerable(`${path}/`)) continue;
        const inside = walk(path);
        if (inside === null) return null;
        found.push(...inside);
      } else if (!isRegenerable(path) && !fs.isIdenticalToMain(path))
        found.push(path);
    }
    return found;
  };
  return { walk, links };
}

/**
 * Sorts the entries of `git ls-files --others --ignored --exclude-standard
 * --directory` (a folder ends with a slash). A link goes to `links`, without
 * its slash, even when its name is regenerable: git deletes the files of its
 * target. Regenerable output is skipped, and so is a file that
 * isIdenticalToMain finds byte-identical to the main checkout's copy. A
 * folder is walked with the same rules, its links collected and its files at
 * risk listed one by one; past the budget it counts at risk as a whole.
 */
export function classifyIgnored(
  entries: string[],
  fs: IgnoredFs,
  budget = WALK_BUDGET,
): { atRisk: string[]; links: string[] } {
  const { walk, links } = walker(fs, budget, false);
  const atRisk: string[] = [];
  for (const entry of entries) {
    const path = entry.replace(/\/+$/, '');
    const kind = fs.kind(path);
    if (kind === 'link') links.push(path);
    else if (isRegenerable(entry)) continue;
    else if (entry.endsWith('/') || kind === 'dir')
      atRisk.push(...(walk(path) ?? [`${path}/`]));
    else if (!fs.isIdenticalToMain(path)) atRisk.push(entry);
  }
  return { atRisk, links };
}

/**
 * The links in the worktree, found from its top when git cannot list the
 * ignored files: never inside .git or regenerable output, and only within
 * the budget.
 */
export function findLinks(
  fs: Pick<IgnoredFs, 'kind' | 'readdir'>,
  budget = WALK_BUDGET,
): string[] {
  const { walk, links } = walker(
    { ...fs, isIdenticalToMain: () => true },
    budget,
    true,
  );
  walk('');
  return links;
}

const MAX_LISTED = 10;

const isEnv = (path: string) =>
  (path.replace(/\/+$/, '').split('/').at(-1) ?? '').startsWith('.env');

/** Environment files first, then git's order; at most MAX_LISTED. */
function listIgnored(paths: string[]) {
  const sorted = [
    ...paths.filter(isEnv),
    ...paths.filter((path) => !isEnv(path)),
  ];
  const more = sorted.length - MAX_LISTED;
  return `${sorted.slice(0, MAX_LISTED).join(', ')}${more > 0 ? ` (and ${more} more)` : ''}`;
}

const refused = (blocker: string): CleanPlan => ({
  blockers: [blocker],
  warnings: [],
  steps: [],
});

export function planWorktreeClean(input: CleanInput): CleanPlan {
  const { target, mainRoot } = input;
  if (!samePath(input.currentRoot, mainRoot))
    return refused(
      `run it from the main checkout ${mainRoot}, not from ${input.currentRoot}`,
    );
  if (samePath(target, mainRoot))
    return refused(`${target} is the main checkout`);
  if (!isStrictlyInside(target, `${mainRoot}-worktrees`))
    return refused(`${target} is outside ${mainRoot}-worktrees/`);

  const { leftovers } = input;
  const contained = leftovers.flatMap((entry) =>
    input.worktrees
      .filter((wt) => isStrictlyInside(wt.path, entry))
      .map((wt) => `${entry} contains the worktree ${wt.path}`),
  );
  if (contained.length > 0)
    return { blockers: contained, warnings: [], steps: [] };
  const leftoverWarnings = leftovers.map(
    (entry) =>
      `${entry} is left over from a removal that stopped halfway, after git checked it for uncommitted work`,
  );
  const leftoverSteps = leftovers.map(
    (entry) => `delete the leftover folder ${entry}`,
  );

  const found = worktreeToRemove(input);
  const worktree = found?.worktree;
  if (
    !worktree &&
    (leftovers.some((entry) => samePath(entry, target)) ||
      (!input.present && leftovers.length > 0))
  )
    return {
      blockers: [],
      warnings: leftoverWarnings,
      steps: [...leftoverSteps, 'git worktree prune'],
    };
  if (!worktree && input.present)
    return refused(
      `${target} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
    );
  if (!found || !worktree)
    return refused(`${target} is not a worktree of this repository`);

  const { present, resumed } = found;
  const blockers: string[] = [];
  const warnings = [...leftoverWarnings];
  if (resumed)
    warnings.push(
      `${target} is gone: continuing a removal that stopped after moving it to ${worktree.path}`,
    );
  const shown = resumed ? worktree.path : target;
  const inTrash = isStrictlyInside(worktree.path, trashDir(mainRoot));
  const dest = trashDestination(mainRoot, worktree.path);
  if (
    present &&
    !inTrash &&
    input.worktrees.some((wt) => samePath(wt.path, dest))
  )
    blockers.push(`${dest} is a registered worktree: remove it first`);
  if (input.status === null)
    blockers.push(`could not read the git status of ${shown}`);
  else if (input.status.length > 0)
    blockers.push(
      `uncommitted changes in ${shown}: ${input.status
        .map((line) => line.slice(3))
        .join(', ')}`,
    );
  if (typeof input.ignored === 'string') {
    if (input.discardIgnored)
      warnings.push(
        `could not list the ignored files of ${shown}: ${input.ignored}: they are deleted unchecked`,
      );
    else
      blockers.push(
        `could not list the ignored files of ${shown}: ${input.ignored}: add --discard-ignored to delete them unchecked`,
      );
  } else if (input.ignored.length > 0) {
    const listed = listIgnored(input.ignored);
    if (input.discardIgnored)
      warnings.push(
        `deletes ignored files that exist only in ${shown}: ${listed}`,
      );
    else
      blockers.push(
        `ignored files that exist only in ${shown} would be deleted: ${listed}: move them out, or add --discard-ignored to delete them`,
      );
  }
  const { branch } = worktree;
  if (branch === null) {
    if (!input.headMerged)
      blockers.push(
        `detached HEAD ${worktree.head.slice(0, 7)} is not merged into origin/main`,
      );
  } else {
    if (typeof input.openPullRequests === 'string')
      blockers.push(
        `could not check the open pull requests of branch ${branch}: ${input.openPullRequests}`,
      );
    else if (input.openPullRequests.length > 0)
      blockers.push(
        `branch ${branch} has an open pull request: ${input.openPullRequests
          .map((n) => `#${n}`)
          .join(', ')}`,
      );
    if (!input.branchMerged)
      warnings.push(
        `branch ${branch} is not merged into origin/main: it is kept`,
      );
  }

  const removedFrom = inTrash ? worktree.path : dest;
  const unlinks = input.links.map(
    (link) =>
      `unlink ${removedFrom}/${link} (its target outside the worktree is kept)`,
  );
  const removal = !present
    ? []
    : [
        ...(inTrash ? [] : [`git worktree move ${worktree.path} ${dest}`]),
        ...unlinks,
        `git worktree remove ${removedFrom}`,
      ];
  const steps = [
    ...leftoverSteps,
    ...removal,
    'git worktree prune',
    ...(branch && input.branchMerged
      ? [`git branch -D ${branch} (merged into origin/main)`]
      : []),
  ];
  return { blockers, warnings, steps };
}

// ---------------------------------------------------------------------------
// Command line: everything below touches git, gh and the disk.

// Variables that tell git which repository or worktree to use. An inherited
// GIT_DIR would make `git status` in the target read another checkout.
const REPOSITORY_LOCATION = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_COMMON_DIR',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_PREFIX',
]);
const childEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !REPOSITORY_LOCATION.has(key.toUpperCase()),
  ),
);

function run(cmd: string[], cwd?: string) {
  try {
    const result = Bun.spawnSync(cmd, {
      cwd,
      env: childEnv,
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });
    return {
      ok: result.exitCode === 0,
      // trimEnd: a porcelain status line starts with a meaningful space.
      out: result.stdout.toString().trimEnd(),
      err: result.stderr.toString().trim(),
    };
  } catch (error) {
    // e.g. gh is not installed
    return { ok: false, out: '', err: String(error) };
  }
}

const lines = (text: string) => text.split(/\r?\n/).filter(Boolean);

const isMerged = (ref: string) =>
  run(['git', 'merge-base', '--is-ancestor', ref, 'origin/main']).ok;

function openPullRequests(branch: string): number[] | string {
  const listed = run([
    'gh',
    'pr',
    'list',
    '--state',
    'open',
    '--head',
    branch,
    '--json',
    'number',
  ]);
  if (!listed.ok) return listed.err || listed.out || 'gh pr list failed';
  try {
    const prs: unknown = JSON.parse(listed.out);
    if (!Array.isArray(prs)) throw new Error('not a list');
    return prs.map((pr: { number?: unknown }) => Number(pr.number));
  } catch {
    return `unexpected gh output: ${listed.out}`;
  }
}

function removeDir(dir: string) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // reported below: the folder still exists
  }
  return !existsSync(dir);
}

const LOCKED_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again: it finishes the removal';
const MOVE_HINT =
  'close terminals, editors and agent sessions in that folder, then run this command again';

/** Something is at the path, even a link whose target is gone. */
function pathTaken(path: string) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The real path, or the path itself when it cannot be resolved. */
function realPath(path: string) {
  try {
    return slashes(realpathSync.native(path));
  } catch {
    return slashes(path);
  }
}

/**
 * A worktree is registered at the path or inside it. Compares real paths:
 * when a parent folder is a junction or a symlink, git records the real path.
 */
function holdsRegisteredWorktree(path: string, worktrees: Worktree[]) {
  const real = realPath(path);
  return worktrees.some((wt) => {
    const registered = realPath(wt.path);
    return samePath(registered, real) || isStrictlyInside(registered, real);
  });
}

/** The entries of a folder, or none when it does not exist. */
function entriesOf(dir: string) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * Prunes the registration and deletes the branch when it is merged into
 * origin/main; returns the error of `git branch -D`, or null.
 */
function pruneAndDeleteMergedBranch(branch: string | null) {
  run(['git', 'worktree', 'prune']);
  // `git branch -d` also compares with the branch's upstream, which can lag
  // behind a branch merged into origin/main: -D runs only after this check.
  if (!branch || !isMerged(`refs/heads/${branch}`)) return null;
  const deleted = run(['git', 'branch', '-D', branch]);
  return deleted.ok ? null : `failed: git branch -D ${branch}: ${deleted.err}`;
}

/** Both files exist and hold the same bytes. Never prints them. */
function sameBytes(a: string, b: string) {
  try {
    if (statSync(a).size !== statSync(b).size) return false;
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}

/** The disk under the worktree at `dir`, read with lstat. */
function diskOf(dir: string, mainRoot: string): IgnoredFs {
  const at = (path: string) => (path ? `${dir}/${path}` : dir);
  return {
    kind: (path) => {
      try {
        const stat = lstatSync(at(path));
        if (stat.isSymbolicLink()) return 'link';
        return stat.isDirectory() ? 'dir' : 'file';
      } catch {
        return null;
      }
    },
    readdir: (path) => {
      try {
        return readdirSync(at(path));
      } catch {
        return null;
      }
    },
    isIdenticalToMain: (path) =>
      sameBytes(at(path), `${slashes(mainRoot)}/${path}`),
  };
}

/**
 * The ignored entries of the worktree at `dir`: the ones at risk (the error
 * of git when it could not list them) and the links. When git cannot list
 * them, the links still come from a walk from the top of the worktree.
 */
function ignoredOf(
  dir: string,
  mainRoot: string,
): { ignored: string[] | string; links: string[] } {
  const listed = run(
    [
      'git',
      'ls-files',
      '--others',
      '--ignored',
      '--exclude-standard',
      '--directory',
      '-z',
    ],
    dir,
  );
  const disk = diskOf(dir, mainRoot);
  if (!listed.ok)
    return {
      ignored: listed.err || listed.out || 'git ls-files failed',
      links: findLinks(disk),
    };
  const { atRisk, links } = classifyIgnored(
    listed.out.split('\0').filter(Boolean),
    disk,
  );
  return { ignored: atRisk, links };
}

const say = (text: string) => console.log(`[worktree-clean] ${text}`);
const fail = (text: string) => console.error(`[worktree-clean] ${text}`);

function cleanWorktree(
  arg: string,
  apply: boolean,
  discardIgnored: boolean,
): number {
  const worktrees = parseWorktrees(
    run(['git', 'worktree', 'list', '--porcelain']).out,
  );
  const mainRoot = worktrees[0]?.path;
  if (!mainRoot) {
    fail('refused: run it inside this repository');
    return 1;
  }
  const currentRoot = run(['git', 'rev-parse', '--show-toplevel']).out;
  const target = resolveTarget(arg, mainRoot, process.cwd());
  const trash = trashDir(mainRoot);
  // Only after git listed the worktrees: an entry it registers is no leftover.
  const leftovers = entriesOf(trash)
    .map((name) => `${trash}/${name}`)
    .filter((entry) => !worktrees.some((wt) => samePath(wt.path, entry)));
  const base = {
    target,
    mainRoot,
    currentRoot,
    worktrees,
    leftovers,
    present: existsSync(target),
    trashedPresent: existsSync(trashDestination(mainRoot, target)),
    // Passing values until the checks below read the real ones.
    status: [] as string[] | null,
    headMerged: true,
    branchMerged: false,
    openPullRequests: [] as number[] | string,
    ignored: [] as string[] | string,
    discardIgnored,
    links: [] as string[],
  };
  const found = worktreeToRemove(base);
  const worktree = found?.worktree;
  const present = found?.present ?? false;
  // Only a registered worktree reaches the network and the status checks.
  let plan = planWorktreeClean(base);
  let links: string[] = [];
  if (worktree && plan.blockers.length === 0) {
    const fetched = run(['git', 'fetch', '-q', 'origin']);
    if (!fetched.ok)
      say(
        `warning: git fetch origin failed, comparing with the last fetched origin/main: ${fetched.err}`,
      );
    const dir = found.resumed ? worktree.path : target;
    const status = present
      ? run(['git', 'status', '--porcelain', '--untracked-files=all'], dir)
      : { ok: true, out: '', err: '' };
    const ignored = present
      ? ignoredOf(dir, mainRoot)
      : { ignored: [], links: [] };
    links = ignored.links;
    plan = planWorktreeClean({
      ...base,
      ...ignored,
      status: status.ok ? lines(status.out) : null,
      headMerged: isMerged(worktree.head),
      branchMerged: worktree.branch
        ? isMerged(`refs/heads/${worktree.branch}`)
        : false,
      openPullRequests: worktree.branch
        ? openPullRequests(worktree.branch)
        : [],
    });
  }

  if (plan.blockers.length > 0) {
    for (const blocker of plan.blockers) fail(`refused: ${blocker}`);
    return 1;
  }
  for (const warning of plan.warnings) say(`warning: ${warning}`);
  for (const step of plan.steps) say(`${apply ? 'run' : 'would run'}: ${step}`);
  if (!apply) {
    say('plan only: add --yes to run it');
    return 0;
  }

  for (const entry of leftovers) {
    // Again just before deleting: another run may have moved a worktree here
    // since the list above.
    const listed = run(['git', 'worktree', 'list', '--porcelain']);
    if (!listed.ok) {
      fail(
        `failed: could not list the worktrees before deleting the leftover ${entry}, so it was kept: ${listed.err}`,
      );
      return 1;
    }
    if (holdsRegisteredWorktree(entry, parseWorktrees(listed.out)))
      say(
        `warning: ${entry} is now a registered worktree or contains one, so it was kept`,
      );
    else if (!removeDir(entry))
      say(`warning: could not delete the leftover ${entry}: ${LOCKED_HINT}`);
  }
  if (!worktree) {
    run(['git', 'worktree', 'prune']);
    // The named leftover itself was kept: that is this run's failure.
    if (pathTaken(target)) {
      fail(`failed: could not delete ${target}`);
      return 1;
    }
    say('done');
    return 0;
  }

  if (present) {
    const failed = removeWorktree(worktree, mainRoot, links);
    if (failed !== null) {
      for (const line of failed) fail(line);
      return 1;
    }
  }
  const branchError = pruneAndDeleteMergedBranch(worktree.branch);
  if (branchError !== null) {
    fail(branchError);
    return 1;
  }
  say('done');
  return 0;
}

/**
 * Moves a present worktree to the trash and removes it there. Returns the
 * lines to report when it fails, or null.
 */
function removeWorktree(
  worktree: Worktree,
  mainRoot: string,
  links: string[],
): string[] | null {
  const trash = trashDir(mainRoot);
  const inTrash = isStrictlyInside(worktree.path, trash);
  const dest = inTrash
    ? worktree.path
    : trashDestination(mainRoot, worktree.path);
  if (!inTrash) {
    const notMoved = `failed: could not move ${worktree.path} to ${dest}, so the worktree was not touched`;
    // `git worktree move` into an existing folder nests the worktree in it.
    if (pathTaken(dest)) return [`${notMoved}: ${dest} already exists`];
    // A process that holds a file or has its working folder in the worktree
    // makes the move fail, before anything is deleted.
    let moved: { ok: boolean; err: string };
    try {
      mkdirSync(trash, { recursive: true });
      moved = run(['git', 'worktree', 'move', worktree.path, dest]);
    } catch (error) {
      moved = { ok: false, err: String(error) };
    }
    if (!moved.ok) return [`${notMoved}: ${moved.err}`, MOVE_HINT];
  }
  const moveBack = () => {
    if (inTrash) return null;
    // Same as the move above: never move into a folder that exists.
    const back = pathTaken(worktree.path)
      ? { ok: false, err: `${worktree.path} already exists` }
      : run(['git', 'worktree', 'move', dest, worktree.path]);
    return back.ok ? null : back.err;
  };
  // Git follows a link while it deletes the worktree and deletes the files
  // of its target: unlinkSync deletes only the link. Each link's target and
  // type are kept first, to recreate it if the worktree stays.
  const unlinked: UnlinkedLink[] = [];
  const linkReport = (restoreIn: string | null) =>
    reportLinks(unlinked, restoreIn);
  for (const link of links) {
    const path = `${dest}/${link}`;
    try {
      const target = readlinkSync(path);
      const type = linkType(path, target);
      unlinkSync(path);
      unlinked.push({ link, target, type });
    } catch (error) {
      const unlinkError = `failed: could not unlink ${path}, so git worktree remove did not run: ${String(error)}`;
      const backError = moveBack();
      return backError === null
        ? [unlinkError, ...linkReport(worktree.path)]
        : [
            unlinkError,
            `failed: could not move it back from ${dest}: ${backError}`,
            `the worktree is now at ${dest}`,
            ...linkReport(dest),
          ];
    }
  }
  // core.longpaths: node_modules holds paths over 260 characters, which git
  // on Windows cannot delete without it. No --force: git checks again for
  // uncommitted work, which an editor may have saved since the check above.
  const removed = run([
    'git',
    '-c',
    'core.longpaths=true',
    'worktree',
    'remove',
    dest,
  ]);
  if (removed.ok) return null;
  const removeError = `failed: git worktree remove: ${removed.err}`;
  // Moving back works only while git still registers the worktree, which
  // proves git refused before deleting anything.
  let backError = '';
  if (!inTrash) {
    const back = moveBack();
    if (back === null) return [removeError, ...linkReport(worktree.path)];
    backError = back;
  }
  const listed = run(['git', 'worktree', 'list', '--porcelain']);
  if (!listed.ok)
    return [
      removeError,
      `failed: git worktree list: ${listed.err}`,
      `the worktree is now at ${dest}`,
      ...linkReport(null),
    ];
  if (holdsRegisteredWorktree(dest, parseWorktrees(listed.out)))
    return inTrash
      ? [removeError, ...linkReport(dest)]
      : [
          removeError,
          `failed: could not move it back from ${dest}: ${backError}`,
          `the worktree is now at ${dest}`,
          ...linkReport(dest),
        ];
  // Git dropped the registration and left part of the folder, which it had
  // already found clean: finish deleting it.
  if (removeDir(dest)) return null;
  // The folder stays in the trash for the next run; the branch goes now.
  const branchError = pruneAndDeleteMergedBranch(worktree.branch);
  return [
    removeError,
    ...(branchError === null ? [] : [branchError]),
    LOCKED_HINT,
    ...linkReport(null),
  ];
}

interface UnlinkedLink {
  /** Relative to the worktree */
  link: string;
  target: string;
  type: 'junction' | 'dir' | 'file' | undefined;
}

/**
 * The type to recreate a link with. On Windows a link to a folder by an
 * absolute path becomes a junction, which needs no privilege, and a relative
 * one a folder symlink; elsewhere the type does not matter.
 */
function linkType(path: string, target: string): UnlinkedLink['type'] {
  if (process.platform !== 'win32') return undefined;
  let folder: boolean;
  try {
    folder = statSync(path).isDirectory();
  } catch {
    // The target is gone: a junction always has an absolute target.
    folder = isAbsolute(target);
  }
  if (!folder) return 'file';
  return isAbsolute(target) ? 'junction' : 'dir';
}

/**
 * Names the links unlinked before the removal and, when the worktree stays
 * registered in `restoreIn`, recreates them there and says which failed.
 */
function reportLinks(unlinked: UnlinkedLink[], restoreIn: string | null) {
  if (unlinked.length === 0) return [];
  const named = `unlinked before the removal: ${unlinked
    .map(({ link, target }) => `${link} (to ${target})`)
    .join(', ')}`;
  if (restoreIn === null) return [named];
  const failures = unlinked.flatMap(({ link, target, type }) => {
    try {
      symlinkSync(target, `${restoreIn}/${link}`, type);
      return [];
    } catch (error) {
      return [`${link}: ${String(error)}`];
    }
  });
  return failures.length === 0
    ? [named, `restored them in ${restoreIn}`]
    : [
        named,
        `failed: could not restore these links in ${restoreIn}: ${failures.join('; ')}`,
      ];
}

if (import.meta.main) {
  const parsed = parseArgs(Bun.argv.slice(2));
  if (parsed.kind === 'help') {
    process.stdout.write(HELP);
    process.exit(0);
  }
  if (parsed.kind === 'error') {
    console.error(`[worktree-clean] ${parsed.message}\n${USAGE}`);
    process.exit(2);
  }
  process.exit(
    cleanWorktree(parsed.target, parsed.apply, parsed.discardIgnored),
  );
}
