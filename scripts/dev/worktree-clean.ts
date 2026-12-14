// Removes a finished worktree under <main checkout>-worktrees/<name>: the
// folder, its registration, and its local branch when that branch is merged
// into origin/main. Run it from the main checkout. Without --yes it only
// prints the plan. See docs/worktrees.md.
//
//   bun run worktree:clean <name>          plan only
//   bun run worktree:clean <name> --yes    do it
//
// It refuses uncommitted or untracked work, the branch of an open pull
// request, a detached HEAD outside origin/main, the main checkout, and a
// folder outside <main checkout>-worktrees/. Before `git worktree remove` it
// writes a marker under <git common dir>/worktree-clean/ with the identity of
// the folder; a folder that Windows could not delete after git dropped its
// registration keeps that marker, and only such a folder, the same one and not
// a new folder at its path, is deleted, with a warning. Every other
// folder without a registration is refused.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, posix, resolve, win32 } from 'node:path';

export const USAGE = 'usage: bun run worktree:clean <name> [--yes]';

const HELP = `${USAGE}

Removes the worktree <main checkout>-worktrees/<name> (a name, or a path to it),
prunes its registration, and deletes its local branch when the branch is merged
into origin/main (checked after git fetch). Without --yes it prints the plan.
Run it from the main checkout. See docs/worktrees.md.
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
   * The target folder is left over from a removal an earlier run started: its
   * marker exists and git already dropped its registration.
   */
  leftover: boolean;
  /** The folder exists on disk */
  present: boolean;
  /** `git status --porcelain` lines, or null when git could not read them */
  status: string[] | null;
  headMerged: boolean;
  branchMerged: boolean;
  /** Open pull request numbers of the branch, or the error of gh */
  openPullRequests: number[] | string;
}

export interface CleanPlan {
  blockers: string[];
  warnings: string[];
  steps: string[];
}

export type ParsedArgs =
  | { kind: 'run'; target: string; apply: boolean }
  | { kind: 'help' }
  | { kind: 'error'; message: string };

export function parseArgs(args: string[]): ParsedArgs {
  let apply = false;
  const targets: string[] = [];
  for (const arg of args) {
    if (arg === '--help' || arg === '-h') return { kind: 'help' };
    if (arg === '--yes') apply = true;
    else if (arg.startsWith('-'))
      return { kind: 'error', message: `unknown option: ${arg}` };
    else targets.push(arg);
  }
  const [target] = targets;
  if (targets.length !== 1 || target === undefined)
    return { kind: 'error', message: 'name one worktree' };
  return { kind: 'run', target, apply };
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

/**
 * The file that marks a folder whose removal this command started, under
 * <git common dir>/worktree-clean/; null outside <main>-worktrees. A nested
 * folder gets one encoded file name, so its marker never marks its parent.
 */
export function markerPath(
  gitCommonDir: string,
  mainRoot: string,
  target: string,
) {
  const parent = `${slashes(mainRoot)}-worktrees`;
  if (!isStrictlyInside(target, parent)) return null;
  const name = slashes(target).slice(parent.length + 1);
  return `${slashes(gitCommonDir)}/worktree-clean/${encodeURIComponent(name)}`;
}

/**
 * The registration folder a worktree's `.git` file points to, when it lies one
 * level under this repository's `.git/worktrees`; null for any other file.
 */
export function leftoverAdminDir(
  gitFile: string,
  gitCommonDir: string,
  /** The folder that holds the `.git` file: a relative gitdir starts there. */
  dir: string,
) {
  const raw = /^gitdir:\s*(.+?)\s*$/m.exec(gitFile)?.[1];
  if (!raw) return null;
  // win32.isAbsolute also accepts /posix/paths.
  const absolute = win32.isAbsolute(raw)
    ? slashes(raw)
    : `${slashes(dir)}/${slashes(raw)}`;
  // Resolve `..` so a gitdir cannot climb out of .git/worktrees.
  const gitdir = posix.normalize(absolute);
  return samePath(posix.dirname(gitdir), `${slashes(gitCommonDir)}/worktrees`)
    ? gitdir
    : null;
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

  const worktree = input.worktrees.find((wt) => samePath(wt.path, target));
  if (!worktree && input.leftover) {
    const contained = input.worktrees
      .filter((wt) => isStrictlyInside(wt.path, target))
      .map((wt) => `${target} contains the worktree ${wt.path}`);
    if (contained.length > 0)
      return { blockers: contained, warnings: [], steps: [] };
    return {
      blockers: [],
      warnings: [
        `${target} is left over from a removal that stopped halfway: its registration is gone, so git cannot check it for uncommitted work`,
      ],
      steps: [`delete the leftover folder ${target}`, 'git worktree prune'],
    };
  }
  if (!worktree && input.present)
    return refused(
      `${target} is not a registered worktree and no earlier run of this command started removing it, so it may hold the only copy of its files: check them, then delete the folder by hand and run git worktree prune`,
    );
  if (!worktree)
    return refused(`${target} is not a worktree of this repository`);

  const blockers: string[] = [];
  const warnings: string[] = [];
  if (input.status === null)
    blockers.push(`could not read the git status of ${target}`);
  else if (input.status.length > 0)
    blockers.push(
      `uncommitted changes in ${target}: ${input.status
        .map((line) => line.slice(3))
        .join(', ')}`,
    );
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

  const steps = [
    ...(input.present ? [`git worktree remove ${worktree.path}`] : []),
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

/**
 * The registration a folder's `.git` file points to: `missing` when there is
 * no `.git` file, null when it is not a file pointing into .git/worktrees.
 */
function registrationOf(dir: string, gitCommonDir: string) {
  const gitFile = join(dir, '.git');
  if (!existsSync(gitFile)) return 'missing';
  if (statSync(gitFile).isDirectory()) return null;
  return leftoverAdminDir(readFileSync(gitFile, 'utf8'), gitCommonDir, dir);
}

/**
 * Which folder is at a path: `dev:ino[:birthtime]`. The inode (the NTFS file
 * ID on Windows) stays while the folder exists, whatever happens to its files;
 * a new folder at the same path gets another one. The birthtime guards against
 * an inode reused on Linux; it is left out when the filesystem reports 0 or
 * the ctime instead, because the ctime changes as files are deleted.
 */
export function folderIdentity(dir: string) {
  const stats = statSync(dir, { bigint: true });
  const birth =
    stats.birthtimeNs > 0n && stats.birthtimeNs !== stats.ctimeNs
      ? `:${stats.birthtimeNs}`
      : '';
  return `${stats.dev}:${stats.ino}${birth}`;
}

/** The marker of a folder names its path, then its identity. */
const markerText = (target: string, identity: string) =>
  `${target}\n${identity}\n`;

/** The folder at dir is the one whose identity the marker holds. */
function isMarkedFolder(marker: string, dir: string) {
  const marked = readFileSync(marker, 'utf8').split('\n')[1]?.split(':');
  if (marked === undefined || marked.length < 2) return false;
  const stats = statSync(dir, { bigint: true });
  const [dev, ino, birth] = marked;
  return (
    dev === `${stats.dev}` &&
    ino === `${stats.ino}` &&
    (birth === undefined || birth === `${stats.birthtimeNs}`)
  );
}

/**
 * Only a folder whose marker exists is a leftover: git can drop a
 * registration for other reasons (a re-cloned main checkout, a hand-deleted
 * .git/worktrees), and then the folder may hold the only copy of its files.
 * The marker must name this very folder: one made at the path after the
 * marked one was deleted is not a leftover. A leftover may have lost its
 * `.git` file; if it still has one, it points to a registration that is gone.
 */
function isLeftover(dir: string, gitCommonDir: string, marker: string | null) {
  if (marker === null || !existsSync(marker)) return false;
  if (!isMarkedFolder(marker, dir)) return false;
  const admin = registrationOf(dir, gitCommonDir);
  return admin === 'missing' || (admin !== null && !existsSync(admin));
}

function writeMarker(marker: string, target: string) {
  try {
    mkdirSync(posix.dirname(marker), { recursive: true });
    writeFileSync(marker, markerText(target, folderIdentity(target)));
    return null;
  } catch (error) {
    return String(error);
  }
}

const removeMarker = (marker: string) => rmSync(marker, { force: true });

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

const say = (text: string) => console.log(`[worktree-clean] ${text}`);
const fail = (text: string) => console.error(`[worktree-clean] ${text}`);

function cleanWorktree(arg: string, apply: boolean): number {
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
  const worktree = worktrees.find((wt) => samePath(wt.path, target));
  const present = existsSync(target);
  const common = run([
    'git',
    'rev-parse',
    '--path-format=absolute',
    '--git-common-dir',
  ]);
  // Without the git common dir there is no marker: nothing is a leftover.
  const marker = common.ok ? markerPath(common.out, mainRoot, target) : null;
  const base = {
    target,
    mainRoot,
    currentRoot,
    worktrees,
    leftover: !worktree && present && isLeftover(target, common.out, marker),
    present,
    // Passing values until the checks below read the real ones.
    status: [] as string[] | null,
    headMerged: true,
    branchMerged: false,
    openPullRequests: [] as number[] | string,
  };
  // Only a registered worktree reaches the network and the status checks.
  let plan = planWorktreeClean(base);
  if (worktree && plan.blockers.length === 0) {
    const fetched = run(['git', 'fetch', '-q', 'origin']);
    if (!fetched.ok)
      say(
        `warning: git fetch origin failed, comparing with the last fetched origin/main: ${fetched.err}`,
      );
    const status = present
      ? run(['git', 'status', '--porcelain', '--untracked-files=all'], target)
      : { ok: true, out: '', err: '' };
    plan = planWorktreeClean({
      ...base,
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

  if (!worktree) {
    if (!removeDir(target)) {
      fail(`failed: could not delete ${target}`);
      fail(LOCKED_HINT);
      return 1;
    }
    if (marker) removeMarker(marker);
    run(['git', 'worktree', 'prune']);
    say('done');
    return 0;
  }

  if (present) {
    // Without the marker a removal that stops halfway could not be finished
    // by a later run: do not start it.
    const written =
      marker === null
        ? `git rev-parse --git-common-dir: ${common.err}`
        : writeMarker(marker, target);
    if (marker === null || written !== null) {
      fail(`failed: could not write the marker of ${target}: ${written}`);
      return 1;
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
      worktree.path,
    ]);
    if (!removed.ok) {
      const listed = run(['git', 'worktree', 'list', '--porcelain']);
      // Without the list, git may still register the folder: keep it. Keep
      // the marker too, unless the .git file shows the registration intact.
      if (!listed.ok) {
        const admin = registrationOf(target, common.out);
        if (admin !== null && admin !== 'missing' && existsSync(admin))
          removeMarker(marker);
        fail(`failed: git worktree remove: ${removed.err}`);
        fail(`failed: git worktree list: ${listed.err}`);
        return 1;
      }
      const stillRegistered = parseWorktrees(listed.out).some((wt) =>
        samePath(wt.path, target),
      );
      // Git refused before deleting anything: keep the folder.
      if (stillRegistered) {
        removeMarker(marker);
        fail(`failed: git worktree remove: ${removed.err}`);
        return 1;
      }
      // Git dropped the registration and left part of the folder, which it
      // had already found clean: finish deleting it.
      if (!removeDir(target)) {
        fail(`failed: git worktree remove: ${removed.err}`);
        fail(LOCKED_HINT);
        return 1;
      }
    }
    removeMarker(marker);
  }
  run(['git', 'worktree', 'prune']);
  // `git branch -d` also compares with the branch's upstream, which can lag
  // behind a branch merged into origin/main: -D runs only after this check.
  const { branch } = worktree;
  if (branch && isMerged(`refs/heads/${branch}`)) {
    const deleted = run(['git', 'branch', '-D', branch]);
    if (!deleted.ok) {
      fail(`failed: git branch -D ${branch}: ${deleted.err}`);
      return 1;
    }
  }
  say('done');
  return 0;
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
  process.exit(cleanWorktree(parsed.target, parsed.apply));
}
